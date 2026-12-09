"use strict";
window.onload = function () {
    main();
};
async function main() {
    const graphicsProcessingUnit = navigator.gpu;
    const adapter = await graphicsProcessingUnit.requestAdapter();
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

    const textureCoordinates = [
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
    const textureCoordinateBuffer = device.createBuffer({
        size: sizeof["vec2"] * textureCoordinates.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const textureCoordinateBufferLayout = {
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
    device.queue.writeBuffer(textureCoordinateBuffer, 0, flatten(textureCoordinates));

    const fileName = "../textures/xamp23.png";
    const response = await fetch(fileName);
    const blob = await response.blob();
    const image = await createImageBitmap(blob, { colorSpaceConversion: "none" });

    const textureGround = device.createTexture({
        size: [image.width, image.height, 1],
        format: "rgba8unorm",
        usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture(
        { source: image, flipY: true },
        { texture: textureGround },
        { width: image.width, height: image.height },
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

    const backgroundColor = vec4(1.0, 1.0, 1.0, 1.0);

    const uniformBuffer = device.createBuffer({
        size: sizeof["mat4"] + 4 * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const uniformBufferShadow = device.createBuffer({
        size: sizeof["mat4"] + 4 * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const depthCorrectionMatrix = mat4(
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

    const fieldOfView = 90;
    let projection = perspective(fieldOfView, canvas.width / canvas.height, 1, 20);
    projection = mult(depthCorrectionMatrix, projection);

    const V = mat4();

    const modelViewProjection = mult(projection, mult(V, M));

    device.queue.writeBuffer(uniformBuffer, 0, flatten(modelViewProjection));
    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"],
        new Float32Array([1.0]),
    );

    const shaderFile = document.getElementById("wgsl").src;
    const shaderCode = await fetch(shaderFile, { cache: "reload" }).then((response) =>
        response.text(),
    );
    const shaderModule = device.createShaderModule({
        code: shaderCode,
    });

    const multisampleCount = 4;

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shaderModule,
            entryPoint: "main_vs",
            buffers: [positionBufferLayout, textureCoordinateBufferLayout],
        },
        fragment: {
            module: shaderModule,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "back",
        },
        multisample: { count: multisampleCount },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const pipelineShadows = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shaderModule,
            entryPoint: "main_vs",
            buffers: [positionBufferLayout, textureCoordinateBufferLayout],
        },
        fragment: {
            module: shaderModule,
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
        multisample: { count: multisampleCount },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "greater",
            format: "depth24plus",
        },
    });

    const multisampleTexture = device.createTexture({
        size: { width: canvas.width, height: canvas.height },
        format: canvasFormat,
        sampleCount: multisampleCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const depthTexture = device.createTexture({
        size: { width: canvas.width, height: canvas.height },
        format: "depth24plus",
        sampleCount: multisampleCount,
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
        const epsilon = 0.0001;
        const orbitRadius = 2.0;
        const l = vec3(orbitRadius * Math.sin(angle), 2, -2 + orbitRadius * Math.cos(angle));
        const n = vec3(0, 1, 0);
        const d = 1.0 + epsilon;

        const a = d + dot(n, l);
        const shadowModelMatrix = mat4(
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

        const shadowModelViewProjection = mult(projection, mult(V, shadowModelMatrix));

        device.queue.writeBuffer(uniformBufferShadow, 0, flatten(shadowModelViewProjection));
        device.queue.writeBuffer(
            uniformBufferShadow,
            sizeof["mat4"],
            new Float32Array([0.0]),
        );

        const commandEncoder = device.createCommandEncoder();
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [
                {
                    view: multisampleTexture.createView(),
                    resolveTarget: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: {
                        r: backgroundColor[0],
                        g: backgroundColor[1],
                        b: backgroundColor[2],
                        a: backgroundColor[3],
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

        renderPass.setPipeline(pipeline);
        renderPass.setIndexBuffer(indexBuffer, "uint32");
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setVertexBuffer(1, textureCoordinateBuffer);

        renderPass.setBindGroup(0, bindGroupGround);
        renderPass.drawIndexed(6);

        renderPass.setPipeline(pipelineShadows);
        renderPass.setBindGroup(0, bindGroupShadows);
        renderPass.drawIndexed(indices.length - 6, 1, 6);

        renderPass.setPipeline(pipeline);
        renderPass.setBindGroup(0, bindGroupObjects);
        renderPass.drawIndexed(indices.length - 6, 1, 6);

        renderPass.end();
        device.queue.submit([commandEncoder.finish()]);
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
