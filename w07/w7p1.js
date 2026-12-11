"use strict";

function subdivideSphere(positions, indices) {
    const triangles = indices.length / 3;
    const newIndices = [];

    for (let i = 0; i < triangles; ++i) {
        const i0 = indices[i * 3 + 0];
        const i1 = indices[i * 3 + 1];
        const i2 = indices[i * 3 + 2];

        const midpoint01 = positions.length;
        const midpoint12 = positions.length + 1;
        const midpoint20 = positions.length + 2;

        positions.push(normalize(add(positions[i0], positions[i1])));
        positions.push(normalize(add(positions[i1], positions[i2])));
        positions.push(normalize(add(positions[i2], positions[i0])));

        newIndices.push(
            i0,
            midpoint01,
            midpoint20,
            midpoint20,
            midpoint01,
            midpoint12,
            midpoint12,
            midpoint01,
            i1,
            midpoint20,
            midpoint12,
            i2,
        );
    }

    return newIndices;
}

function getOptions() {
    return {
        mipmapEnabled: document.getElementById("toggle-mipmap").checked,
        wrappingMode: document.getElementById("texture-wrapping").value,
        magnificationFilter: document.getElementById("mag-filter").value,
        minificationFilter: document.getElementById("min-filter").value,
        mipmapFilter: document.getElementById("mipmap-filter").value,
    };
}

function wireframeUI(onChange) {
    const identifiers = [
        "toggle-mipmap",
        "texture-wrapping",
        "mag-filter",
        "min-filter",
        "mipmap-filter",
    ];
    for (const identifier of identifiers) document.getElementById(identifier).onchange = onChange;
}

async function loadImageBitmap(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load: ${url}`);
    const blob = await response.blob();
    return await createImageBitmap(blob, { colorSpaceConversion: "none" });
}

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
        alphaMode: "opaque",
    });

    const M_SQRT2 = Math.sqrt(2.0);
    const M_SQRT6 = Math.sqrt(6.0);

    let positions = [
        vec3(0.0, 0.0, 1.0),
        vec3(0.0, (2.0 * M_SQRT2) / 3.0, -1.0 / 3.0),
        vec3(-M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
        vec3(M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
    ];

    let indices = new Uint32Array([0, 1, 2, 0, 3, 1, 1, 3, 2, 0, 2, 3]);

    const subdivisions = 6;
    for (let i = 0; i < subdivisions; ++i) {
        indices = new Uint32Array(subdivideSphere(positions, indices));
    }

    const positionBuffer = device.createBuffer({
        size: sizeof["vec3"] * positions.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));

    const indexBuffer = device.createBuffer({
        size: indices.byteLength,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indexBuffer, 0, indices);

    const backgroundColor = vec4(0, 0, 0, 1);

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
        perspective(45, canvas.width / canvas.height, 0.1, 100.0),
    );
    const M = mat4();

    const uniformBuffer = device.createBuffer({
        size: 64,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const shaderFile = document.getElementById("wgsl").src;
    const shaderCode = await fetch(shaderFile, { cache: "reload" }).then((response) =>
        response.text(),
    );
    const shaderModule = device.createShaderModule({ code: shaderCode });

    const multisampleCount = 4;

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
        multisample: { count: multisampleCount },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const multisampleTexture = device.createTexture({
        size: [canvas.width, canvas.height, 1],
        format: canvasFormat,
        sampleCount: multisampleCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const depthTexture = device.createTexture({
        size: [canvas.width, canvas.height, 1],
        format: "depth24plus",
        sampleCount: multisampleCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const cubemapFiles = [
        "../textures/cm_right.png",
        "../textures/cm_left.png",
        "../textures/cm_top.png",
        "../textures/cm_bottom.png",
        "../textures/cm_front.png",
        "../textures/cm_back.png",
    ];

    const images = await Promise.all(cubemapFiles.map(loadImageBitmap));
    const width = images[0].width;
    const height = images[0].height;

    const mipmapCount = numMipLevels(width, height);

    const cubeTexture = device.createTexture({
        dimension: "2d",
        size: [width, height, 6],
        format: "rgba8unorm",
        mipLevelCount: mipmapCount,
        usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
    });

    for (let layer = 0; layer < 6; ++layer) {
        device.queue.copyExternalImageToTexture(
            { source: images[layer], flipY: true },
            { texture: cubeTexture, mipLevel: 0, origin: [0, 0, layer] },
            { width: width, height: height },
        );
    }

    generateMipmap(device, cubeTexture);

    let sampler = null;
    let cubeView = null;

    function updateSamplerAndView() {
        const options = getOptions();

        cubeView = cubeTexture.createView({
            dimension: "cube",
            baseMipLevel: 0,
            mipLevelCount: options.mipmapEnabled ? mipmapCount : 1,
        });

        sampler = device.createSampler({
            addressModeU: options.wrappingMode,
            addressModeV: options.wrappingMode,
            addressModeW: options.wrappingMode,
            magFilter: options.magnificationFilter,
            minFilter: options.minificationFilter,
            mipmapFilter: options.mipmapEnabled ? options.mipmapFilter : "nearest",
        });

        document.getElementById("mipmap-filter").disabled = !options.mipmapEnabled;
    }

    updateSamplerAndView();

    const orbitRadius = 4.0;
    let angle = 0.0;

    let shouldAnimate = false;
    let lastTime = performance.now();
    document.getElementById("toggle-animate").onclick = () => {
        shouldAnimate = !shouldAnimate;
        if (shouldAnimate) {
            lastTime = performance.now();
            requestAnimationFrame(animate);
        }
    };

    function render() {
        const eye = vec3(orbitRadius * Math.sin(angle), 0.0, orbitRadius * Math.cos(angle));
        const V = lookAt(eye, vec3(0, 0, 0), vec3(0, 1, 0));
        const modelViewProjection = mult(projection, mult(V, M));
        device.queue.writeBuffer(uniformBuffer, 0, flatten(modelViewProjection));

        const bindGroup = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: sampler },
                { binding: 2, resource: cubeView },
            ],
        });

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
        renderPass.setBindGroup(0, bindGroup);
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setIndexBuffer(indexBuffer, "uint32");
        renderPass.drawIndexed(indices.length);
        renderPass.end();

        device.queue.submit([commandEncoder.finish()]);
    }

    function animate(timestamp) {
        const deltaTime = timestamp - lastTime;
        lastTime = timestamp;

        angle += deltaTime * 0.0012;

        render();
        if (shouldAnimate) requestAnimationFrame(animate);
    }

    function onUIChange() {
        updateSamplerAndView();
        render();
    }

    wireframeUI(onUIChange);

    render();
}
