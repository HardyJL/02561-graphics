"use strict";

function setupInputListeners(onchange) {
    document.getElementById("emitted-radiance").oninput = onchange;
    document.getElementById("ambient-radiance").oninput = onchange;
    document.getElementById("diffuse").oninput = onchange;
    document.getElementById("specular").oninput = onchange;
    document.getElementById("shininess").oninput = onchange;
}

function getOptions() {
    const emittedRadianceSlider = document.getElementById("emitted-radiance");
    const ambientRadianceSlider = document.getElementById("ambient-radiance");
    const diffuseSlider = document.getElementById("diffuse");
    const specularSlider = document.getElementById("specular");
    const shininessSlider = document.getElementById("shininess");

    return {
        emittedRadianceSlider: parseFloat(emittedRadianceSlider.value),
        ambientRadianceSlider: parseFloat(ambientRadianceSlider.value),
        diffuseSlider: parseFloat(diffuseSlider.value),
        specularSlider: parseFloat(specularSlider.value),
        shininessSlider: parseFloat(shininessSlider.value),
    };
}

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

    const positionBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [
            {
                format: "float32x4",
                offset: 0,
                shaderLocation: 0,
            },
        ],
    };

    const objFileName = new URL("../assets/teapot.obj", document.baseURI).href;
    const obj = await readOBJFile(objFileName, 1, true);
    if (!obj) throw new Error(`Could not load teapot mesh from ${objFileName}`);

    const teapotPositions = obj.vertices;
    const teapotPositionBuffer = device.createBuffer({
        size: sizeof["vec4"] * teapotPositions.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(teapotPositionBuffer, 0, flatten(teapotPositions));

    const teapotColors = obj.colors;
    const teapotColorBuffer = device.createBuffer({
        size: sizeof["vec4"] * teapotColors.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const teapotColorBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [
            {
                format: "float32x4",
                offset: 0,
                shaderLocation: 1,
            },
        ],
    };
    device.queue.writeBuffer(teapotColorBuffer, 0, flatten(teapotColors));

    const teapotNormals = obj.normals;
    const teapotNormalBuffer = device.createBuffer({
        size: sizeof["vec4"] * teapotNormals.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const teapotNormalBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [
            {
                format: "float32x4",
                offset: 0,
                shaderLocation: 2,
            },
        ],
    };
    device.queue.writeBuffer(teapotNormalBuffer, 0, flatten(teapotNormals));

    const teapotIndices = obj.indices;
    const teapotIndexBuffer = device.createBuffer({
        size: sizeof["vec4"] * teapotIndices.length,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(teapotIndexBuffer, 0, teapotIndices);

    const uniformBufferSize = sizeof["mat4"] * 3 + sizeof["vec4"] * 4;

    const teapotUniformBuffer = device.createBuffer({
        size: uniformBufferSize,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const groundShadowUniformBuffer = device.createBuffer({
        size: uniformBufferSize,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const teapotShadowUniformBuffer = device.createBuffer({
        size: uniformBufferSize,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    let positionsGround = [
        vec3(-2, -1, -1),
        vec3(2, -1, -1),
        vec3(2, -1, -5),
        vec3(-2, -1, -5),
    ];

    let indicesGround = new Uint32Array([0, 1, 2, 0, 2, 3]);

    const groundPositionBuffer = device.createBuffer({
        size: sizeof["vec3"] * positionsGround.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });

    const groundPositionBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [
            {
                format: "float32x3",
                offset: 0,
                shaderLocation: 0,
            },
        ],
    };

    const groundIndexBuffer = device.createBuffer({
        size: sizeof["vec3"] * indicesGround.length,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });

    const groundTexCoords = [
        vec2(0.0, 0.0),
        vec2(1.0, 0.0),
        vec2(1.0, 1.0),
        vec2(0.0, 1.0),
    ];
    const groundTexCoordBuffer = device.createBuffer({
        size: sizeof["vec2"] * groundTexCoords.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const groundTexCoordBufferLayout = {
        arrayStride: sizeof["vec2"],
        attributes: [
            {
                format: "float32x2",
                offset: 0,
                shaderLocation: 3,
            },
        ],
    };

    device.queue.writeBuffer(groundPositionBuffer, 0, flatten(positionsGround));
    device.queue.writeBuffer(groundIndexBuffer, 0, indicesGround);
    device.queue.writeBuffer(groundTexCoordBuffer, 0, flatten(groundTexCoords));

    const fileName = "../textures/xamp23.png";
    const response = await fetch(fileName);
    if (!response.ok) throw new Error("Failed to load texture " + fileName);
    const blob = await response.blob();
    const img = await createImageBitmap(blob, { colorSpaceConversion: "none" });

    const groundTexture = device.createTexture({
        size: [img.width, img.height, 1],
        format: "rgba8unorm",
        usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
        { source: img, flipY: true },
        { texture: groundTexture },
        { width: img.width, height: img.height },
    );

    groundTexture.sampler = device.createSampler({
        addressModeU: "clamp-to-edge",
        addressModeV: "clamp-to-edge",
        minFilter: "linear",
        magFilter: "linear",
    });

    const bgColor = vec4(0.3921, 0.5843, 0.9294, 1.0);

    const groundUniformBuffer = device.createBuffer({
        size: uniformBufferSize,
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

    const lightProjection = mult(Mst, perspective(90, 1, 0.1, 10));
    const lightTarget = vec3(0, -1, -3);

    const shadowMapSize = 1024;

    const shadowTexture = device.createTexture({
        size: [shadowMapSize, shadowMapSize, 1],
        format: "rgba32float",
        usage:
            GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });

    const shadowDepthTexture = device.createTexture({
        size: [shadowMapSize, shadowMapSize, 1],
        format: "depth24plus",
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const wgslFile = document.getElementById("wgsl").src;
    const wgslCode = await fetch(wgslFile, { cache: "reload" }).then((r) =>
        r.text(),
    );
    const wgsl = device.createShaderModule({ code: wgslCode });

    const msaaCount = 4;

    const groundPipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs_ground",
            buffers: [groundPositionBufferLayout, groundTexCoordBufferLayout],
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs_ground",
            targets: [{ format: canvasFormat }],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "none",
        },
        multisample: { count: msaaCount },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const teapotPipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs_teapot",
            buffers: [
                positionBufferLayout,
                teapotColorBufferLayout,
                teapotNormalBufferLayout,
            ],
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs_teapot",
            targets: [{ format: canvasFormat }],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "none",
        },
        multisample: { count: msaaCount },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const groundShadowPipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs_shadow",
            buffers: [groundPositionBufferLayout],
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs_shadow",
            targets: [{ format: "rgba32float" }],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "none",
        },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const teapotShadowPipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs_shadow",
            buffers: [positionBufferLayout],
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs_shadow",
            targets: [{ format: "rgba32float" }],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "none",
        },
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

    const groundBindGroup = device.createBindGroup({
        layout: groundPipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: groundUniformBuffer } },
            { binding: 1, resource: groundTexture.sampler },
            { binding: 2, resource: groundTexture.createView() },
            { binding: 3, resource: shadowTexture.createView() },
        ],
    });

    const teapotBindGroup = device.createBindGroup({
        layout: teapotPipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: teapotUniformBuffer } },
            { binding: 3, resource: shadowTexture.createView() },
        ],
    });

    const groundShadowBindGroup = device.createBindGroup({
        layout: groundShadowPipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: groundShadowUniformBuffer } },
        ],
    });

    const teapotShadowBindGroup = device.createBindGroup({
        layout: teapotShadowPipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: teapotShadowUniformBuffer } },
        ],
    });

    document.getElementById("toggle-animate-light").onclick = () => {
        animateLight = !animateLight;

        // Start the loop only when this is the first active animation.
        if (animateLight && !animateTeapot) {
            lastTime = performance.now();
            requestAnimationFrame(animate);
        }
    };

    document.getElementById("toggle-animate-teapot").onclick = () => {
        animateTeapot = !animateTeapot;

        // Start the loop only when this is the first active animation.
        if (animateTeapot && !animateLight) {
            lastTime = performance.now();
            requestAnimationFrame(animate);
        }
    };

    let lastTime = performance.now();
    let animateLight = false;
    let animateTeapot = false;

    let lightAngle = 90;
    const lightRadius = 2.0;
    let lightPos = vec3(
        lightRadius * Math.sin(lightAngle),
        2,
        -2 + lightRadius * Math.cos(lightAngle),
    );

    function updateLightPosition(timestamp) {
        lightAngle += (timestamp - lastTime) * 0.0025;
        lightPos = vec3(
            lightRadius * Math.sin(lightAngle),
            2,
            -2 + lightRadius * Math.cos(lightAngle),
        );
    }

    let teapotY = -1;
    let direction = 1;
    let mTeapot = mult(translate(0, teapotY, -3), scalem(0.25, 0.25, 0.25));
    let mvpTeapot = mult(projection, mult(V, mTeapot));
    const eye = vec3(0, 0, 0);

    function updateTeatpotPosition(timestamp) {
        teapotY = teapotY + direction * 0.0005 * (timestamp - lastTime);

        if (teapotY < -1.0) {
            teapotY = -1.0;
            direction = 1;
        } else if (teapotY > -0.5) {
            teapotY = -0.5;
            direction = -1;
        }

        mTeapot = mult(translate(0, teapotY, -3), scalem(0.25, 0.25, 0.25));
        mvpTeapot = mult(projection, mult(V, mTeapot));
    }

    function updateUniforms() {
        const options = getOptions();

        const lightView = lookAt(lightPos, lightTarget, vec3(0, 1, 0));
        const lightMvp = mult(lightProjection, lightView);
        const teapotShadowMvp = mult(lightMvp, mTeapot);

        const teapotUniforms = new Float32Array([
            ...flatten(eye),
            1.0,
            ...flatten(lightPos),
            options.emittedRadianceSlider,
            options.ambientRadianceSlider,
            options.diffuseSlider,
            options.specularSlider,
            options.shininessSlider,
        ]);

        const groundUniforms = new Float32Array([
            ...flatten(eye),
            1.0,
            ...flatten(lightPos),
            options.emittedRadianceSlider,
            options.ambientRadianceSlider,
            options.diffuseSlider,
            options.specularSlider,
            options.shininessSlider,
        ]);

        device.queue.writeBuffer(teapotUniformBuffer, 0, flatten(mvpTeapot));
        device.queue.writeBuffer(
            teapotUniformBuffer,
            sizeof["mat4"],
            flatten(mTeapot),
        );
        device.queue.writeBuffer(
            teapotUniformBuffer,
            sizeof["mat4"] * 2,
            flatten(lightMvp),
        );
        device.queue.writeBuffer(
            teapotUniformBuffer,
            sizeof["mat4"] * 3,
            teapotUniforms,
        );

        device.queue.writeBuffer(groundUniformBuffer, 0, flatten(mvp));
        device.queue.writeBuffer(
            groundUniformBuffer,
            sizeof["mat4"],
            flatten(M),
        );
        device.queue.writeBuffer(
            groundUniformBuffer,
            sizeof["mat4"] * 2,
            flatten(lightMvp),
        );
        device.queue.writeBuffer(
            groundUniformBuffer,
            sizeof["mat4"] * 3,
            groundUniforms,
        );

        device.queue.writeBuffer(
            groundShadowUniformBuffer,
            0,
            flatten(lightMvp),
        );
        device.queue.writeBuffer(
            teapotShadowUniformBuffer,
            0,
            flatten(teapotShadowMvp),
        );
    }

    function animate(timestamp) {
        if (animateLight) {
            updateLightPosition(timestamp);
        }
        if (animateTeapot) {
            updateTeatpotPosition(timestamp);
        }

        lastTime = timestamp;
        updateUniforms();
        render();

        // Keep the loop alive only while something is animating.
        if (animateLight || animateTeapot) {
            requestAnimationFrame(animate);
        }
    }

    function render() {
        const encoder = device.createCommandEncoder();

        const shadowPass = encoder.beginRenderPass({
            colorAttachments: [
                {
                    view: shadowTexture.createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: { r: 1.0, g: 1.0, b: 1.0, a: 1.0 },
                },
            ],
            depthStencilAttachment: {
                view: shadowDepthTexture.createView(),
                depthLoadOp: "clear",
                depthClearValue: 1.0,
                depthStoreOp: "store",
            },
        });

        shadowPass.setPipeline(groundShadowPipeline);
        shadowPass.setIndexBuffer(groundIndexBuffer, "uint32");
        shadowPass.setVertexBuffer(0, groundPositionBuffer);
        shadowPass.setBindGroup(0, groundShadowBindGroup);
        shadowPass.drawIndexed(6);

        shadowPass.setPipeline(teapotShadowPipeline);
        shadowPass.setIndexBuffer(teapotIndexBuffer, "uint32");
        shadowPass.setVertexBuffer(0, teapotPositionBuffer);
        shadowPass.setBindGroup(0, teapotShadowBindGroup);
        shadowPass.drawIndexed(teapotIndices.length);

        shadowPass.end();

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

        pass.setPipeline(groundPipeline);
        pass.setIndexBuffer(groundIndexBuffer, "uint32");
        pass.setVertexBuffer(0, groundPositionBuffer);
        pass.setVertexBuffer(1, groundTexCoordBuffer);
        pass.setBindGroup(0, groundBindGroup);
        pass.drawIndexed(6);

        pass.setPipeline(teapotPipeline);
        pass.setIndexBuffer(teapotIndexBuffer, "uint32");
        pass.setVertexBuffer(0, teapotPositionBuffer);
        pass.setVertexBuffer(1, teapotColorBuffer);
        pass.setVertexBuffer(2, teapotNormalBuffer);
        pass.setBindGroup(0, teapotBindGroup);
        pass.drawIndexed(teapotIndices.length);

        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    setupInputListeners(() => {
        if (!(animateLight || animateTeapot)) {
            requestAnimationFrame(animate);
        }
    });

    requestAnimationFrame(animate);
}
