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

function subdivideIndices(indices) {
    const triangles = indices.length / 3;
    const newIndices = [];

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
    const newIndices = [];

    for (let i = 0; i < triangles; ++i) {
        const i0 = indices[i * 12 + 0];
        const i1 = indices[i * 12 + 8];
        const i2 = indices[i * 12 + 11];
        newIndices.push(i0, i1, i2);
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
    if (!response.ok) throw new Error(`Failed to load image: ${url}`);
    const blob = await response.blob();
    return await createImageBitmap(blob, { colorSpaceConversion: "none" });
}

function makeOrbit(canvas) {
    const state = {
        yaw: 0.0,
        pitch: 0.0,
        dragging: false,
        lastX: 0,
        lastY: 0,
        radius: 4.0,
    };

    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

    canvas.addEventListener("mousedown", (event) => {
        state.dragging = true;
        state.lastX = event.clientX;
        state.lastY = event.clientY;
    });

    window.addEventListener("mouseup", () => {
        state.dragging = false;
    });

    window.addEventListener("mousemove", (event) => {
        if (!state.dragging) return;

        const deltaX = event.clientX - state.lastX;
        const deltaY = event.clientY - state.lastY;
        state.lastX = event.clientX;
        state.lastY = event.clientY;

        state.yaw += deltaX * 0.005;
        state.pitch += deltaY * 0.005;
        state.pitch = clamp(state.pitch, -1.2, 1.2);
    });

    canvas.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            state.radius *= event.deltaY > 0 ? 1.05 : 0.95;
            state.radius = clamp(state.radius, 2.0, 12.0);
        },
        { passive: false },
    );

    return state;
}

async function main() {
    const adapter = await navigator.gpu.requestAdapter();
    const device = await adapter.requestDevice();

    const canvas = document.getElementById("my-canvas");
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format: canvasFormat, alphaMode: "opaque" });

    const M_SQRT2 = Math.sqrt(2.0);
    const M_SQRT6 = Math.sqrt(6.0);

    let positions = [
        vec3(0.0, 0.0, 1.0),
        vec3(0.0, (2.0 * M_SQRT2) / 3.0, -1.0 / 3.0),
        vec3(-M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
        vec3(M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
    ];

    let indices = new Uint32Array([0, 1, 2, 0, 3, 1, 1, 3, 2, 0, 2, 3]);

    const maxSubdivisions = 8;
    const minSubdivisions = 0;

    let subdivisions = 6;
    let calculatedSubdivisions = 0;

    for (let i = 0; i < subdivisions; ++i) {
        indices = new Uint32Array(subdivideSphere(positions, indices));
        calculatedSubdivisions++;
    }

    const valueText = document.getElementById("value");
    valueText.textContent = String(subdivisions);

    document.getElementById("plus").onclick = () => {
        if (subdivisions >= maxSubdivisions) return;

        subdivisions++;
        valueText.textContent = String(subdivisions);

        if (subdivisions > calculatedSubdivisions) {
            indices = new Uint32Array(subdivideSphere(positions, indices));
            calculatedSubdivisions++;
        } else {
            indices = new Uint32Array(subdivideIndices(indices));
        }

        requestAnimationFrame(render);
    };

    document.getElementById("minus").onclick = () => {
        if (subdivisions <= minSubdivisions) return;

        subdivisions--;
        valueText.textContent = String(subdivisions);
        indices = new Uint32Array(courseIndices(indices));

        requestAnimationFrame(render);
    };

    const maximumVertices = 4 * 4 ** maxSubdivisions;
    const maximumIndexCount = 12 * 4 ** maxSubdivisions;

    const positionBuffer = device.createBuffer({
        size: sizeof["vec3"] * maximumVertices,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });

    const indexBuffer = device.createBuffer({
        size: 4 * maximumIndexCount,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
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

    let projection = mult(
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
    const shader = device.createShaderModule({ code: shaderCode });

    const multisampleCount = 4;

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shader,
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
            module: shader,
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

    const earthURL = "../textures/earth.jpg";
    const image = await loadImageBitmap(earthURL);

    const mipmapCount = numMipLevels(image.width, image.height);

    const texture = device.createTexture({
        size: [image.width, image.height, 1],
        format: "rgba8unorm",
        mipLevelCount: mipmapCount,
        usage:
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.RENDER_ATTACHMENT,
    });

    device.queue.copyExternalImageToTexture(
        { source: image, flipY: true },
        { texture, mipLevel: 0 },
        { width: image.width, height: image.height },
    );
    generateMipmap(device, texture);

    let sampler = null;
    let textureView = null;

    function updateSamplerAndView() {
        const options = getOptions();

        textureView = texture.createView({
            baseMipLevel: 0,
            mipLevelCount: options.mipmapEnabled ? mipmapCount : 1,
        });

        sampler = device.createSampler({
            addressModeU: options.wrappingMode,
            addressModeV: options.wrappingMode,
            magFilter: options.magnificationFilter,
            minFilter: options.minificationFilter,
            mipmapFilter: options.mipmapEnabled ? options.mipmapFilter : "nearest",
        });

        document.getElementById("mipmap-filter").disabled = !options.mipmapEnabled;
    }

    updateSamplerAndView();

    const orbit = makeOrbit(canvas);

    let shouldAnimate = false;
    let lastTime = performance.now();
    document.getElementById("toggle-animate").onclick = () => {
        shouldAnimate = !shouldAnimate;
        if (shouldAnimate) {
            lastTime = performance.now();
            requestAnimationFrame(animate);
        }
    };

    function computeEye() {
        const orbitRadius = orbit.radius;
        const cosinePitch = Math.cos(orbit.pitch);
        const sinePitch = Math.sin(orbit.pitch);
        const cosineYaw = Math.cos(orbit.yaw);
        const sineYaw = Math.sin(orbit.yaw);

        const x = orbitRadius * sineYaw * cosinePitch;
        const y = orbitRadius * sinePitch;
        const z = orbitRadius * cosineYaw * cosinePitch;

        return vec3(x, y, z);
    }

    function render() {
        device.queue.writeBuffer(positionBuffer, 0, flatten(positions));
        device.queue.writeBuffer(indexBuffer, 0, indices);

        const eye = computeEye();
        const V = lookAt(eye, vec3(0, 0, 0), vec3(0, 1, 0));
        const modelViewProjection = mult(projection, mult(V, M));
        device.queue.writeBuffer(uniformBuffer, 0, flatten(modelViewProjection));

        const bindGroup = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: uniformBuffer } },
                { binding: 1, resource: sampler },
                { binding: 2, resource: textureView },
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
        orbit.yaw += deltaTime * 0.0012;

        render();
        if (shouldAnimate) requestAnimationFrame(animate);
    }

    function onUIChange() {
        updateSamplerAndView();
        render();
    }

    wireframeUI(onUIChange);

    render();

    window.addEventListener("mousemove", () => {
        if (orbit.dragging) render();
    });
    canvas.addEventListener("wheel", () => render());
}

window.onload = main;
