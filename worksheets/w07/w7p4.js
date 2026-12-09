"use strict";

function subdivideSphere(positions, indices) {
    const triangles = indices.length / 3;
    let newIndices = [];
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

function subdivideIndices(indices) {
    const triangles = indices.length / 3;
    let newIndices = [];
    for (let i = 0; i < triangles; ++i) {
        const i0 = indices[i * 3 + 0];
        const i1 = indices[i * 3 + 1];
        const i2 = indices[i * 3 + 2];
        const midpoint01 = triangles + i * 3 + 0;
        const midpoint12 = triangles + i * 3 + 1;
        const midpoint20 = triangles + i * 3 + 2;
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

function courseIndices(indices) {
    const triangles = indices.length / 12;
    let newIndices = [];
    for (let i = 0; i < triangles; ++i) {
        let i0 = indices[i * 12 + 0];
        let i1 = indices[i * 12 + 8];
        let i2 = indices[i * 12 + 11];
        newIndices.push(i0, i1, i2);
    }
    return newIndices;
}

function setupInputListeners(render) {
    document.getElementById("toggle-mipmap").onchange = render;
    document.getElementById("texture-wrapping").onchange = render;
    document.getElementById("mag-filter").onchange = render;
    document.getElementById("min-filter").onchange = render;
    document.getElementById("mipmap-filter").onchange = render;
}

function getOptions() {
    const mipmapToggle = document.getElementById("toggle-mipmap");
    const wrappingSelect = document.getElementById("texture-wrapping");
    const magnificationFilterSelect = document.getElementById("mag-filter");
    const minificationFilterSelect = document.getElementById("min-filter");
    const mipmapFilterSelect = document.getElementById("mipmap-filter");

    return {
        mipmapEnabled: mipmapToggle.checked,
        wrappingMode: wrappingSelect.value,
        magnificationFilter: magnificationFilterSelect.value,
        minificationFilter: minificationFilterSelect.value,
        mipmapFilter: mipmapFilterSelect.value,
    };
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

    const initialSubdivisions = 6;
    const maxSubdivisions = 8;
    for (let i = 0; i < initialSubdivisions; ++i) {
        indices = new Uint32Array(subdivideSphere(positions, indices));
    }

    let shouldAnimate = false;
    document.getElementById("toggle-animate").onclick = () => {
        shouldAnimate = !shouldAnimate;
        if (shouldAnimate) {
            lastTime = performance.now();
            requestAnimationFrame(animate);
        }
    };

    const positionBuffer = device.createBuffer({
        size: sizeof["vec3"] * 4 ** (maxSubdivisions + 1),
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
        size: sizeof["vec3"] * 4 ** (maxSubdivisions + 1),
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });

    const cubemapFiles = [
        "../textures/cm_left.png",
        "../textures/cm_right.png",
        "../textures/cm_top.png",
        "../textures/cm_bottom.png",
        "../textures/cm_back.png",
        "../textures/cm_front.png",
    ];

    const images = await Promise.all(
        cubemapFiles.map(async (filename) => {
            const response = await fetch(filename);
            const blob = await response.blob();
            return await createImageBitmap(blob, {
                colorSpaceConversion: "none",
            });
        }),
    );

    const normalMap = await createImageBitmap(
        await (await fetch("../textures/normalmap.png")).blob(),
        { colorSpaceConversion: "none" },
    );

    const normalTexture = device.createTexture({
        dimension: "2d",
        size: [normalMap.width, normalMap.height, 1],
        format: "rgba8unorm",
        usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
    });

    device.queue.copyExternalImageToTexture(
        { source: normalMap, flipY: true },
        { texture: normalTexture },
        { width: normalMap.width, height: normalMap.height },
    );

    normalTexture.sampler = device.createSampler({
        addressModeU: "repeat",
        addressModeV: "repeat",
        minFilter: "linear",
        magFilter: "linear",
        mipmapFilter: "linear",
    });

    const backgroundColor = vec4(0.0, 0.0, 0.0, 1.0);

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

    let projection = perspective(120, canvas.width / canvas.height, 0.1, 100);
    projection = mult(depthCorrectionMatrix, projection);

    const orbitRadius = 2;
    let angle = 0;

    const uniformBuffer = device.createBuffer({
        size: sizeof["mat4"] * 2 + 4 * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const backgroundUniformBuffer = device.createBuffer({
        size: sizeof["mat4"] * 2 + 4 * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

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
            buffers: [positionBufferLayout],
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

    let cubeTexture;
    function updateTextureRender() {
        const options = getOptions();

        cubeTexture = device.createTexture({
            dimension: "2d",
            size: [images[0].width, images[0].height, 6],
            format: "rgba8unorm",
            usage:
                GPUTextureUsage.COPY_DST |
                GPUTextureUsage.TEXTURE_BINDING |
                GPUTextureUsage.RENDER_ATTACHMENT,
        });

        images.forEach((image, i) => {
            device.queue.copyExternalImageToTexture(
                { source: image, flipY: true },
                { texture: cubeTexture, origin: [0, 0, i] },
                { width: image.width, height: image.height },
            );
        });

        cubeTexture.sampler = device.createSampler({
            addressModeU: options.wrappingMode,
            addressModeV: options.wrappingMode,
            minFilter: options.minificationFilter,
            magFilter: options.magnificationFilter,
            mipmapFilter: options.mipmapFilter,
        });
    }
    updateTextureRender();

    function render() {
        const bindGroup = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: cubeTexture.sampler },
                {
                    binding: 2,
                    resource: cubeTexture.createView({ dimension: "cube" }),
                },
                { binding: 3, resource: normalTexture.sampler },
                { binding: 4, resource: normalTexture.createView() },
            ],
        });

        const bindGroupBg = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: backgroundUniformBuffer } },
                { binding: 1, resource: cubeTexture.sampler },
                {
                    binding: 2,
                    resource: cubeTexture.createView({ dimension: "cube" }),
                },
                { binding: 3, resource: normalTexture.sampler },
                { binding: 4, resource: normalTexture.createView() },
            ],
        });

        const eye = vec3(orbitRadius * Math.sin(angle), 0, orbitRadius * Math.cos(angle));
        const V = lookAt(eye, vec3(0, 0, 0), vec3(0, 1, 0));
        const modelViewProjection = mult(projection, mult(V, M));

        let inverseView = inverse(V);
        inverseView[0][3] = 0;
        inverseView[1][3] = 0;
        inverseView[2][3] = 0;
        inverseView[3][3] = 0;

        const textureMatrix = mult(inverseView, inverse(projection));

        const backgroundPositions = [
            vec3(-1, -1, 0.999),
            vec3(-1, 1, 0.999),
            vec3(1, -1, 0.999),
            vec3(1, 1, 0.999),
        ];

        const backgroundIndices = new Uint32Array([0, 2, 1, 2, 3, 1]);

        device.queue.writeBuffer(uniformBuffer, 0, flatten(modelViewProjection));
        device.queue.writeBuffer(uniformBuffer, 64, flatten(mat4()));
        device.queue.writeBuffer(uniformBuffer, 128, flatten(eye));
        device.queue.writeBuffer(
            uniformBuffer,
            128 + 3 * 4,
            new Uint32Array([1]),
        );

        device.queue.writeBuffer(backgroundUniformBuffer, 0, flatten(mat4()));
        device.queue.writeBuffer(backgroundUniformBuffer, 64, flatten(textureMatrix));
        device.queue.writeBuffer(backgroundUniformBuffer, 128, flatten(eye));
        device.queue.writeBuffer(
            backgroundUniformBuffer,
            128 + 3 * 4,
            new Uint32Array([0]),
        );

        device.queue.writeBuffer(positionBuffer, 0, flatten(backgroundPositions));
        device.queue.writeBuffer(indexBuffer, 0, backgroundIndices);

        device.queue.writeBuffer(positionBuffer, 4 * 3 * 4, flatten(positions));
        device.queue.writeBuffer(indexBuffer, 4 * 6, indices);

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

        renderPass.setBindGroup(0, bindGroup);
        renderPass.drawIndexed(indices.length, 1, 6, 4);

        renderPass.setBindGroup(0, bindGroupBg);
        renderPass.drawIndexed(backgroundIndices.length, 1);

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

    function updateAndRender() {
        updateTextureRender();
        render();
    }

    setupInputListeners(updateAndRender);
    render();
}
