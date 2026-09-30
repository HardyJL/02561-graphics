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

async function loadCubemapWithFallback(filenames) {
    const bases = ["../textures/", "../cubemaps/"];
    let lastError = null;

    for (const base of bases) {
        try {
            const images = await Promise.all(
                filenames.map((file) => loadImageBitmap(base + file)),
            );
            return { images, base };
        } catch (error) {
            lastError = error;
        }
    }
    throw lastError ?? new Error("Cubemap load failed.");
}

window.onload = function () {
    main();
};
async function main() {
    try {
        const graphicsProcessingUnit = navigator.gpu;
        const adapter = await graphicsProcessingUnit.requestAdapter();
        if (!adapter)
            throw new Error("No GPU adapter (WebGPU not available?).");
        const device = await adapter.requestDevice();
        const canvas = document.getElementById("my-canvas");
        const context = canvas.getContext("webgpu");
        const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

        context.configure({
            device,
            format: canvasFormat,
            alphaMode: "opaque",
        });

        const farPlaneDistance = 0.9999;
        const backgroundPositions = [
            vec3(-1, -1, farPlaneDistance),
            vec3(1, -1, farPlaneDistance),
            vec3(1, 1, farPlaneDistance),
            vec3(-1, 1, farPlaneDistance),
        ];
        const backgroundIndices = new Uint32Array([0, 1, 2, 0, 2, 3]);

        const M_SQRT2 = Math.sqrt(2.0);
        const M_SQRT6 = Math.sqrt(6.0);

        let spherePositions = [
            vec3(0.0, 0.0, 1.0),
            vec3(0.0, (2.0 * M_SQRT2) / 3.0, -1.0 / 3.0),
            vec3(-M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
            vec3(M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
        ];

        let sphereIndices = new Uint32Array([
            0, 1, 2, 0, 3, 1, 1, 3, 2, 0, 2, 3,
        ]);

        const subdivisions = 6;
        for (let i = 0; i < subdivisions; ++i) {
            sphereIndices = new Uint32Array(
                subdivideSphere(spherePositions, sphereIndices),
            );
        }

        function makeVB(vec3Array) {
            const buffer = device.createBuffer({
                size: sizeof["vec3"] * vec3Array.length,
                usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
            });
            device.queue.writeBuffer(buffer, 0, flatten(vec3Array));
            return buffer;
        }

        function makeIB(indices) {
            const buffer = device.createBuffer({
                size: 4 * indices.length,
                usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
            });
            device.queue.writeBuffer(buffer, 0, indices);
            return buffer;
        }

        const backgroundVertexBuffer = makeVB(backgroundPositions);
        const backgroundIndexBuffer = makeIB(backgroundIndices);

        const sphereVertexBuffer = makeVB(spherePositions);
        const sphereIndexBuffer = makeIB(sphereIndices);

        const shaderFile = document.getElementById("wgsl").src;
        const shaderCode = await fetch(shaderFile, { cache: "reload" }).then((response) =>
            response.text(),
        );
        const shaderModule = device.createShaderModule({ code: shaderCode });

        const multisampleCount = 4;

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

        const vertexBufferLayout = {
            arrayStride: sizeof["vec3"],
            attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
        };

        const backgroundPipeline = device.createRenderPipeline({
            layout: "auto",
            vertex: {
                module: shaderModule,
                entryPoint: "main_vs",
                buffers: [vertexBufferLayout],
            },
            fragment: {
                module: shaderModule,
                entryPoint: "main_fs",
                targets: [{ format: canvasFormat }],
            },
            primitive: { topology: "triangle-list", cullMode: "none" },
            multisample: { count: multisampleCount },
            depthStencil: {
                depthWriteEnabled: false,
                depthCompare: "always",
                format: "depth24plus",
            },
        });

        const spherePipeline = device.createRenderPipeline({
            layout: "auto",
            vertex: {
                module: shaderModule,
                entryPoint: "main_vs",
                buffers: [vertexBufferLayout],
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

        const cubemapFiles = [
            "cm_left.png",
            "cm_right.png",
            "cm_top.png",
            "cm_bottom.png",
            "cm_back.png",
            "cm_front.png",
        ];

        const { images } = await loadCubemapWithFallback(cubemapFiles);
        const width = images[0].width,
            height = images[0].height;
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

        const backgroundUniformBuffer = device.createBuffer({
            size: sizeof["mat4"] * 2,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        const sphereUniformBuffer = device.createBuffer({
            size: sizeof["mat4"] * 2,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });

        let sampler = null;
        let cubeView = null;
        let backgroundBindGroup = null;
        let sphereBindGroup = null;

        function rebuildSamplerViewAndBindGroups() {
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

            document.getElementById("mipmap-filter").disabled =
                !options.mipmapEnabled;

            backgroundBindGroup = device.createBindGroup({
                layout: backgroundPipeline.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: backgroundUniformBuffer } },
                    { binding: 1, resource: sampler },
                    { binding: 2, resource: cubeView },
                ],
            });

            sphereBindGroup = device.createBindGroup({
                layout: spherePipeline.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: sphereUniformBuffer } },
                    { binding: 1, resource: sampler },
                    { binding: 2, resource: cubeView },
                ],
            });
        }

        rebuildSamplerViewAndBindGroups();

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

        const fieldOfViewY = 105;
        const projection = mult(
            depthCorrectionMatrix,
            perspective(fieldOfViewY, canvas.width / canvas.height, 0.1, 100.0),
        );

        const M = mat4();

        const orbitRadius = 2.2;
        let angle = 0.0;

        function rotationOnlyInverseView(V) {
            const inverseView = inverse(V);
            inverseView[0][3] = 0.0;
            inverseView[1][3] = 0.0;
            inverseView[2][3] = 0.0;
            inverseView[3] = vec4(0.0, 0.0, 0.0, 1.0);
            return inverseView;
        }

        function render() {
            const eye = vec3(orbitRadius * Math.sin(angle), 0.0, orbitRadius * Math.cos(angle));
            const V = lookAt(eye, vec3(0, 0, 0), vec3(0, 1, 0));

            const sphereModelViewProjection = mult(projection, mult(V, M));

            const inverseProjection = inverse(projection);
            const inverseViewRotation = rotationOnlyInverseView(V);
            const backgroundTextureMatrix = mult(inverseViewRotation, inverseProjection);

            device.queue.writeBuffer(backgroundUniformBuffer, 0, flatten(mat4()));
            device.queue.writeBuffer(
                backgroundUniformBuffer,
                sizeof["mat4"],
                flatten(backgroundTextureMatrix),
            );

            device.queue.writeBuffer(sphereUniformBuffer, 0, flatten(sphereModelViewProjection));
            device.queue.writeBuffer(
                sphereUniformBuffer,
                sizeof["mat4"],
                flatten(mat4()),
            );

            const commandEncoder = device.createCommandEncoder();
            const renderPass = commandEncoder.beginRenderPass({
                colorAttachments: [
                    {
                        view: multisampleTexture.createView(),
                        resolveTarget: context.getCurrentTexture().createView(),
                        loadOp: "clear",
                        storeOp: "store",
                        clearValue: { r: 0, g: 0, b: 0, a: 1 },
                    },
                ],
                depthStencilAttachment: {
                    view: depthTexture.createView(),
                    depthLoadOp: "clear",
                    depthClearValue: 1.0,
                    depthStoreOp: "store",
                },
            });

            renderPass.setPipeline(backgroundPipeline);
            renderPass.setBindGroup(0, backgroundBindGroup);
            renderPass.setVertexBuffer(0, backgroundVertexBuffer);
            renderPass.setIndexBuffer(backgroundIndexBuffer, "uint32");
            renderPass.drawIndexed(backgroundIndices.length);

            renderPass.setPipeline(spherePipeline);
            renderPass.setBindGroup(0, sphereBindGroup);
            renderPass.setVertexBuffer(0, sphereVertexBuffer);
            renderPass.setIndexBuffer(sphereIndexBuffer, "uint32");
            renderPass.drawIndexed(sphereIndices.length);

            renderPass.end();
            device.queue.submit([commandEncoder.finish()]);
        }

        let shouldAnimate = false;
        let lastTime = performance.now();

        function animate(timestamp) {
            const deltaTime = timestamp - lastTime;
            lastTime = timestamp;
            angle += deltaTime * 0.0012;
            render();
            if (shouldAnimate) requestAnimationFrame(animate);
        }

        document.getElementById("toggle-animate").onclick = () => {
            shouldAnimate = !shouldAnimate;
            if (shouldAnimate) {
                lastTime = performance.now();
                requestAnimationFrame(animate);
            }
        };

        function onUIChange() {
            rebuildSamplerViewAndBindGroups();
            render();
        }
        wireframeUI(onUIChange);

        render();
    } catch (error) {
        console.error(error);
        alert("ERROR:\n" + (error?.message ?? String(error)));
    }
}
