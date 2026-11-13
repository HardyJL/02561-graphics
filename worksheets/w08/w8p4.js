"use strict";
window.onload = function () {
    main();
};
async function main() {
    const gpu = navigator.gpu;
    const adapter = await gpu.requestAdapter();
    const device = await adapter.requestDevice();
    const canvas = document.getElementById("my-canvas");
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

    context.configure({
        device,
        format: canvasFormat,
    });

    let positions = [
        vec3(-2, -1, -1),
        vec3(2, -1, -1),
        vec3(2, -1, -5),
        vec3(-2, -1, -5),

        vec3(0.25, -0.5, -1.25),
        vec3(0.75, -0.5, -1.25),
        vec3(0.75, -0.5, -1.75),
        vec3(0.25, -0.5, -1.75),

        vec3(-1, -1, -2.5),
        vec3(-1, -1, -3.0),
        vec3(-1, 0, -3.0),
        vec3(-1, 0, -2.5),
    ];

    let indices = new Uint32Array([
        0, 1, 2, 0, 2, 3,

        4, 5, 6, 4, 6, 7,

        8, 9, 10, 8, 10, 11,
    ]);

    const positionBuffer = device.createBuffer({
        size: sizeof["vec3"] * positions.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const positionBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [
            {
                format: "float32x3",
                offset: 0,
                shaderLocation: 0,
            },
        ],
    };

    const indexBuffer = device.createBuffer({
        size: sizeof["vec3"] * indices.length,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });

    const texCoords = [
        vec2(0.0, 0.0),
        vec2(1.0, 0.0),
        vec2(1.0, 1.0),
        vec2(0.0, 1.0),

        vec2(0.0, 0.0),
        vec2(1.0, 0.0),
        vec2(1.0, 1.0),
        vec2(0.0, 1.0),

        vec2(0.0, 0.0),
        vec2(1.0, 0.0),
        vec2(1.0, 1.0),
        vec2(0.0, 1.0),
    ];
    const texCoordBuffer = device.createBuffer({
        size: sizeof["vec2"] * texCoords.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const texCoordBufferLayout = {
        arrayStride: sizeof["vec2"],
        attributes: [
            {
                format: "float32x2",
                offset: 0,
                shaderLocation: 1,
            },
        ],
    };

    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));
    device.queue.writeBuffer(indexBuffer, 0, indices);
    device.queue.writeBuffer(texCoordBuffer, 0, flatten(texCoords));

    const fileName = "../textures/xamp23.png";
    const response = await fetch(fileName);
    const blob = await response.blob();
    const img = await createImageBitmap(blob, { colorSpaceConversion: "none" });

    const textureGround = device.createTexture({
        size: [img.width, img.height, 1],
        format: "rgba8unorm",
        usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
        { source: img, flipY: true },
        { texture: textureGround },
        { width: img.width, height: img.height },
    );

    textureGround.sampler = device.createSampler({
        addressModeU: "clamp-to-edge",
        addressModeV: "clamp-to-edge",
        minFilter: "linear",
        magFilter: "linear",
    });

    const textureRed = device.createTexture({
        size: [1, 1, 1],
        format: "rgba8unorm",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    device.queue.writeTexture(
        { texture: textureRed },
        new Uint8Array([255, 0, 0, 255]),
        { offset: 0, bytesPerRow: 4, rowsPerImage: 1 },
        [1, 1, 1],
    );

    textureRed.sampler = device.createSampler({
        addressModeU: "clamp-to-edge",
        addressModeV: "clamp-to-edge",
        minFilter: "nearest",
        magFilter: "linear",
    });

    const bgColor = vec4(1.0, 1.0, 1.0, 1.0);

    // visibility is a single f32; pad the uniform buffer to 16 bytes.
    const uniformBuffer = device.createBuffer({
        size: sizeof["mat4"] + 4 * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    // visibility is a single f32; pad the uniform buffer to 16 bytes.
    const uniformBufferShadow = device.createBuffer({
        size: sizeof["mat4"] + 4 * 4,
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

    const center = translate(0, 0, 0);
    const M = center;

    const fov = 90;
    let projection = perspective(fov, canvas.width / canvas.height, 1, 20);
    projection = mult(Mst, projection);

    const V = mat4();

    const mvp = mult(projection, mult(V, M));

    device.queue.writeBuffer(uniformBuffer, 0, flatten(mvp));
    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"],
        new Float32Array([1.0]),
    );

    const wgslFile = document.getElementById("wgsl").src;
    const wgslCode = await fetch(wgslFile, { cache: "reload" }).then((r) =>
        r.text(),
    );
    const wgsl = device.createShaderModule({
        code: wgslCode,
    });

    const msaaCount = 4;

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs",
            buffers: [positionBufferLayout, texCoordBufferLayout],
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

    const pipelineShadows = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs",
            buffers: [positionBufferLayout, texCoordBufferLayout],
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs",
            targets: [
                {
                    format: canvasFormat,
                    blend: {
                        color: {
                            operation: "add",
                            srcFactor: "src-alpha",
                            dstFactor: "one-minus-src-alpha",
                        },
                        alpha: {
                            operation: "add",
                            srcFactor: "one",
                            dstFactor: "zero",
                        },
                    },
                },
            ],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "none",
        },
        multisample: { count: msaaCount },
        depthStencil: {
            depthWriteEnabled: true,
            // "greater" avoids drawing shadow fragments in front of the caster.
            depthCompare: "greater",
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

    const bindGroupGround = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: uniformBuffer } },
            { binding: 1, resource: textureGround.sampler },
            { binding: 2, resource: textureGround.createView() },
        ],
    });

    const bindGroupShadows = device.createBindGroup({
        layout: pipelineShadows.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: uniformBufferShadow } },
            { binding: 1, resource: textureRed.sampler },
            { binding: 2, resource: textureRed.createView() },
        ],
    });

    const bindGroupObjects = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: uniformBuffer } },
            { binding: 1, resource: textureRed.sampler },
            { binding: 2, resource: textureRed.createView() },
        ],
    });

    let shouldAnimate = false;
    document.getElementById("toggle-animate").onclick = () => {
        shouldAnimate = !shouldAnimate;
        if (shouldAnimate) {
            lastTime = performance.now();
            requestAnimationFrame(animate);
        }
    };
    let angle = 90;

    function render() {
        // Small offset avoids z-fighting between shadows and the ground.
        const epsilon = 0.0001;
        const r = 2.0;
        const l = vec3(r * Math.sin(angle), 2, -2 + r * Math.cos(angle));
        const n = vec3(0, 1, 0);
        const d = 1.0 + epsilon;

        const a = d + dot(n, l);
        const Mshadow = mat4(
            a - l[0] * n[0],
            -l[0] * n[1],
            -l[0] * n[2],
            -l[0] * d,
            -l[1] * n[0],
            a - l[1] * n[1],
            -l[1] * n[2],
            -l[1] * d,
            -l[2] * n[0],
            -l[2] * n[1],
            a - l[2] * n[2],
            -l[2] * d,
            -n[0],
            -n[1],
            -n[2],
            a - d,
        );

        const mvpShadow = mult(projection, mult(V, Mshadow));

        device.queue.writeBuffer(uniformBufferShadow, 0, flatten(mvpShadow));
        device.queue.writeBuffer(
            uniformBufferShadow,
            sizeof["mat4"],
            new Float32Array([0.0]),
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
                        r: bgColor[0],
                        g: bgColor[1],
                        b: bgColor[2],
                        a: bgColor[3],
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
        pass.setIndexBuffer(indexBuffer, "uint32");
        pass.setVertexBuffer(0, positionBuffer);
        pass.setVertexBuffer(1, texCoordBuffer);

        pass.setBindGroup(0, bindGroupGround);
        pass.drawIndexed(6);

        pass.setPipeline(pipelineShadows);
        pass.setBindGroup(0, bindGroupShadows);
        pass.drawIndexed(indices.length - 6, 1, 6);

        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroupObjects);
        pass.drawIndexed(indices.length - 6, 1, 6);

        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    let lastTime = performance.now();

    function animate(timestamp) {
        angle += (timestamp - lastTime) * 0.0015;
        lastTime = timestamp;
        render();
        if (shouldAnimate) {
            requestAnimationFrame(animate);
        }
    }

    render();
}
