"use strict";

async function main() {
    if (!navigator.gpu) throw new Error("WebGPU not supported.");

    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("Failed to get GPU adapter.");
    const device = await adapter.requestDevice();

    const canvas = document.getElementById("my-canvas");
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format: canvasFormat });

    const objFilename = "../assets/suzanne.obj";
    const obj = await readOBJFile(objFilename, 1.0, true);

    const emittedRadianceSlider = document.getElementById("emitted-radiance");
    const ambientRadianceSlider = document.getElementById("ambient-radiance");
    const diffuseSlider = document.getElementById("diffuse");
    const specularSlider = document.getElementById("specular");
    const shininessSlider = document.getElementById("shininess");

    let Le = parseFloat(emittedRadianceSlider.value);
    let La = parseFloat(ambientRadianceSlider.value);
    let kd = parseFloat(diffuseSlider.value);
    let ks = parseFloat(specularSlider.value);
    let s = parseFloat(shininessSlider.value);

    const request = () => requestAnimationFrame(render);
    emittedRadianceSlider.oninput = () => {
        Le = parseFloat(emittedRadianceSlider.value);
        request();
    };
    ambientRadianceSlider.oninput = () => {
        La = parseFloat(ambientRadianceSlider.value);
        request();
    };
    diffuseSlider.oninput = () => {
        kd = parseFloat(diffuseSlider.value);
        request();
    };
    specularSlider.oninput = () => {
        ks = parseFloat(specularSlider.value);
        request();
    };
    shininessSlider.oninput = () => {
        s = parseFloat(shininessSlider.value);
        request();
    };

    let shouldAnimate = false;
    let lastTime = performance.now();
    document.getElementById("toggle-animate").onclick = () => {
        shouldAnimate = !shouldAnimate;
        if (shouldAnimate) {
            lastTime = performance.now();
            requestAnimationFrame(animate);
        }
    };

    const positions = obj.vertices;
    const colors = obj.colors;
    const normals = obj.normals;
    const indices = obj.indices;

    const positionBuffer = device.createBuffer({
        size: sizeof["vec4"] * positions.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));

    const colorBuffer = device.createBuffer({
        size: sizeof["vec4"] * colors.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(colorBuffer, 0, flatten(colors));

    const normalBuffer = device.createBuffer({
        size: sizeof["vec4"] * normals.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(normalBuffer, 0, flatten(normals));

    const indicesBuffer = device.createBuffer({
        size: indices.byteLength,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indicesBuffer, 0, indices);

    const positionBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [{ format: "float32x4", offset: 0, shaderLocation: 0 }],
    };
    const colorBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [{ format: "float32x4", offset: 0, shaderLocation: 1 }],
    };
    const normalBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [{ format: "float32x4", offset: 0, shaderLocation: 2 }],
    };

    const uniformBuffer = device.createBuffer({
        size: 60 * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const Mst = mat4(
        1.0,
        0.0,
        0.0,
        0.0,
        0.0,
        1.0,
        0.0,
        0.0,
        0.0,
        0.0,
        0.5,
        0.5,
        0.0,
        0.0,
        0.0,
        1.0,
    );

    const M = mult(translate(0, -0.6, 0), scalem(0.9, 0.9, 0.9));

    let projection = perspective(45, canvas.width / canvas.height, 0.1, 100);
    projection = mult(Mst, projection);

    const r = 4.0;
    let angle = 0.0;

    const lightWorld = vec3(2.5, 2.5, 2.5);

    const wgslFile = document.getElementById("wgsl").src;
    const wgslCode = await fetch(wgslFile, { cache: "reload" }).then((r) =>
        r.text(),
    );
    const wgsl = device.createShaderModule({ code: wgslCode });

    const msaaCount = 4;

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs",
            buffers: [
                positionBufferLayout,
                colorBufferLayout,
                normalBufferLayout,
            ],
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "back",
        },
        multisample: { count: msaaCount },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const msaaTexture = device.createTexture({
        size: { width: canvas.width, height: canvas.height },
        format: canvasFormat,
        sampleCount: msaaCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const depthTexture = device.createTexture({
        size: { width: canvas.width, height: canvas.height },
        format: "depth24plus",
        sampleCount: msaaCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
    });

    const bgcolor = vec4(0.3921, 0.5843, 0.9294, 1.0);

    function render() {
        const eyeWorld = vec3(r * Math.sin(angle), 0.6, r * Math.cos(angle));
        const V = lookAt(eyeWorld, vec3(0, 0, 0), vec3(0, 1, 0));

        const MV = mult(V, M);
        const MVP = mult(projection, MV);

        const normalMat = transpose(inverse(MV));

        const lightView4 = mult(
            V,
            vec4(lightWorld[0], lightWorld[1], lightWorld[2], 1.0),
        );
        const lightView = vec4(
            lightView4[0],
            lightView4[1],
            lightView4[2],
            1.0,
        );

        device.queue.writeBuffer(
            uniformBuffer,
            0,
            new Float32Array(flatten(lightView)),
        );
        device.queue.writeBuffer(
            uniformBuffer,
            16,
            new Float32Array([Le, La, kd, ks]),
        );
        device.queue.writeBuffer(
            uniformBuffer,
            32,
            new Float32Array([s, 0, 0, 0]),
        );
        device.queue.writeBuffer(
            uniformBuffer,
            48,
            new Float32Array(flatten(MVP)),
        );
        device.queue.writeBuffer(
            uniformBuffer,
            112,
            new Float32Array(flatten(MV)),
        );
        device.queue.writeBuffer(
            uniformBuffer,
            176,
            new Float32Array(flatten(normalMat)),
        );

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
            colorAttachments: [
                {
                    view: msaaTexture.createView(),
                    resolveTarget: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: {
                        r: bgcolor[0],
                        g: bgcolor[1],
                        b: bgcolor[2],
                        a: bgcolor[3],
                    },
                },
            ],
            depthStencilAttachment: {
                view: depthTexture.createView(),
                depthLoadOp: "clear",
                depthClearValue: 1.0,
                depthStoreOp: "store",
            },
        });

        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.setIndexBuffer(indicesBuffer, "uint32");
        pass.setVertexBuffer(0, positionBuffer);
        pass.setVertexBuffer(1, colorBuffer);
        pass.setVertexBuffer(2, normalBuffer);
        pass.drawIndexed(indices.length);

        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    function animate(ts) {
        angle += (ts - lastTime) * 0.0018;
        lastTime = ts;

        render();
        if (shouldAnimate) requestAnimationFrame(animate);
    }

    render();
}

window.onload = () => main();
