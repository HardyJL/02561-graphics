"use strict";

function createCheckerboardTexture(textureSize, numberOfRows, numberOfColumns) {
    const texels = new Uint8Array(4 * textureSize * textureSize);

    for (let i = 0; i < textureSize; ++i) {
        for (let j = 0; j < textureSize; ++j) {
            const patchX = Math.floor(i / (textureSize / numberOfRows));
            const patchY = Math.floor(j / (textureSize / numberOfColumns));
            const colorValue = patchX % 2 !== patchY % 2 ? 255 : 0;

            const index = 4 * (i * textureSize + j);
            texels[index + 0] = colorValue;
            texels[index + 1] = colorValue;
            texels[index + 2] = colorValue;
            texels[index + 3] = 255;
        }
    }

    return texels;
}

function getOptions() {
    const mipmapEnabled = document.getElementById("toggle-mipmap").checked;
    const wrappingMode = document.getElementById("texture-wrapping").value;
    const magnificationFilter = document.getElementById("mag-filter").value;
    const minificationFilter = document.getElementById("min-filter").value;
    const mipmapFilter = document.getElementById("mipmap-filter").value;

    return { mipmapEnabled, wrappingMode, magnificationFilter, minificationFilter, mipmapFilter };
}

function wireframeUI(render) {
    const identifiers = [
        "toggle-mipmap",
        "texture-wrapping",
        "mag-filter",
        "min-filter",
        "mipmap-filter",
    ];
    for (const identifier of identifiers) document.getElementById(identifier).onchange = render;
}

async function main() {
    const adapter = await navigator.gpu.requestAdapter();
    const device = await adapter.requestDevice();

    const canvas = document.getElementById("my-canvas");
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

    context.configure({ device, format: canvasFormat, alphaMode: "opaque" });

    const positions = [
        vec3(-4, -1, -1),
        vec3(4, -1, -1),
        vec3(4, -1, -21),
        vec3(-4, -1, -21),
    ];

    const indices = new Uint32Array([0, 1, 2, 0, 2, 3]);

    const textureCoordinates = [
        vec2(-1.5, 0.0),
        vec2(2.5, 0.0),
        vec2(2.5, 10.0),
        vec2(-1.5, 10.0),
    ];

    const positionBuffer = device.createBuffer({
        size: sizeof["vec3"] * positions.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));

    const textureCoordinateBuffer = device.createBuffer({
        size: sizeof["vec2"] * textureCoordinates.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(textureCoordinateBuffer, 0, flatten(textureCoordinates));

    const indexBuffer = device.createBuffer({
        size: indices.byteLength,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indexBuffer, 0, indices);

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

    const projection = mult(
        depthCorrectionMatrix,
        perspective(90, canvas.width / canvas.height, 0.1, 100.0),
    );
    const V = mat4();
    const M = mat4();
    const modelViewProjection = mult(projection, mult(V, M));

    const uniformBuffer = device.createBuffer({
        size: 64,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(uniformBuffer, 0, flatten(modelViewProjection));

    const shaderFile = document.getElementById("wgsl").src;
    const shaderCode = await fetch(shaderFile, { cache: "reload" }).then((response) =>
        response.text(),
    );
    const shaderModule = device.createShaderModule({ code: shaderCode });

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shaderModule,
            entryPoint: "main_vs",
            buffers: [
                {
                    arrayStride: sizeof["vec3"],
                    attributes: [
                        { shaderLocation: 0, offset: 0, format: "float32x3" },
                    ],
                },
                {
                    arrayStride: sizeof["vec2"],
                    attributes: [
                        { shaderLocation: 1, offset: 0, format: "float32x2" },
                    ],
                },
            ],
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
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const depthTexture = device.createTexture({
        size: [canvas.width, canvas.height, 1],
        format: "depth24plus",
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const textureSize = 64;
    const texels = createCheckerboardTexture(textureSize, 8, 8);
    const fullMipmapCount = numMipLevels(textureSize, textureSize);

    function updateMipmapUI() {
        const enabled = document.getElementById("toggle-mipmap").checked;
        document.getElementById("mipmap-filter").disabled = !enabled;
    }

    const backgroundColor = vec4(0.3921, 0.5843, 0.9294, 1.0);

    function render() {
        const options = getOptions();
        updateMipmapUI();

        const mipmapLevelCount = options.mipmapEnabled ? fullMipmapCount : 1;

        const texture = device.createTexture({
            size: [textureSize, textureSize, 1],
            format: "rgba8unorm",
            mipLevelCount: mipmapLevelCount,
            usage:
                GPUTextureUsage.COPY_DST |
                GPUTextureUsage.TEXTURE_BINDING |
                GPUTextureUsage.RENDER_ATTACHMENT,
        });

        device.queue.writeTexture(
            { texture, mipLevel: 0 },
            texels,
            { bytesPerRow: textureSize * 4, rowsPerImage: textureSize },
            { width: textureSize, height: textureSize, depthOrArrayLayers: 1 },
        );

        if (options.mipmapEnabled) generateMipmap(device, texture);

        const sampler = device.createSampler({
            addressModeU: options.wrappingMode,
            addressModeV: options.wrappingMode,
            magFilter: options.magnificationFilter,
            minFilter: options.minificationFilter,
            mipmapFilter: options.mipmapEnabled ? options.mipmapFilter : "nearest",
        });

        const bindGroup = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: sampler },
                { binding: 2, resource: texture.createView() },
            ],
        });

        const commandEncoder = device.createCommandEncoder();
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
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
        renderPass.setBindGroup(0, bindGroup);
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setVertexBuffer(1, textureCoordinateBuffer);
        renderPass.setIndexBuffer(indexBuffer, "uint32");
        renderPass.drawIndexed(indices.length);
        renderPass.end();

        device.queue.submit([commandEncoder.finish()]);
    }

    wireframeUI(render);
    render();
}

window.onload = main;
