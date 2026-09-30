"use strict";
window.onload = function () {
    main();
};

function createGPUBuffer(device, data, usage) {
    const buffer = device.createBuffer({
        size: data.byteLength,
        usage,
    });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
}

async function loadShaderModule(device, scriptIdentifier) {
    const scriptElement = document.getElementById(scriptIdentifier);
    if (!scriptElement) {
        throw new Error(
            `Shader script element with id '${scriptIdentifier}' not found.`,
        );
    }

    const response = await fetch(scriptElement.src, { cache: "reload" });
    if (!response.ok) {
        throw new Error(
            `Failed to load WGSL shader file from ${scriptElement.src}`,
        );
    }

    const shaderCode = await response.text();
    return device.createShaderModule({ code: shaderCode });
}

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

    const cubePositions = [
        vec3(0, 0, 0),
        vec3(1, 0, 0),
        vec3(1, 1, 0),
        vec3(0, 1, 0),
        vec3(0, 0, 1),
        vec3(1, 0, 1),
        vec3(1, 1, 1),
        vec3(0, 1, 1),
    ];

    const wireframeIndices = new Uint16Array([
        0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7,
    ]);

    const vertexColors = Array.from({ length: cubePositions.length }, () =>
        vec4(0, 0, 0, 1),
    );

    const flatPositions = flatten(cubePositions);
    const flatColors = flatten(vertexColors);

    const positionBuffer = createGPUBuffer(
        device,
        flatPositions,
        GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    );

    const colorBuffer = createGPUBuffer(
        device,
        flatColors,
        GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    );

    const indexBuffer = createGPUBuffer(
        device,
        wireframeIndices,
        GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    );

    const positionBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
    };

    const colorBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [{ shaderLocation: 1, offset: 0, format: "float32x4" }],
    };

    const modelMatrix = translate(-0.5, -0.5, -0.5);

    const cameraEye = vec3(2, 2, 2);
    const cameraTarget = vec3(0, 0, 0);
    const cameraUp = vec3(0, 1, 0);
    const viewMatrix = lookAt(cameraEye, cameraTarget, cameraUp);

    const rawProjectionMatrix = ortho(-1.2, 1.2, -1.2, 1.2, -5, 5);
    const depthCorrectionMatrix = mat4(
        1,
        0,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        0.5,
        0.5,
        0,
        0,
        0,
        1,
    );
    const projectionMatrix = mult(depthCorrectionMatrix, rawProjectionMatrix);

    const modelViewProjectionMatrix = mult(projectionMatrix, mult(viewMatrix, modelMatrix));

    const uniformBuffer = createGPUBuffer(
        device,
        flatten(modelViewProjectionMatrix),
        GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    );

    const shaderModule = await loadShaderModule(device, "wgsl");

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shaderModule,
            entryPoint: "main_vs",
            buffers: [positionBufferLayout, colorBufferLayout],
        },
        fragment: {
            module: shaderModule,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: {
            topology: "line-list",
        },
    });

    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
    });

    const backgroundColor = { r: 0.3921, g: 0.5843, b: 0.9294, a: 1.0 };

    const commandEncoder = device.createCommandEncoder();
    const renderPassEncoder = commandEncoder.beginRenderPass({
        colorAttachments: [
            {
                view: context.getCurrentTexture().createView(),
                loadOp: "clear",
                storeOp: "store",
                clearValue: backgroundColor,
            },
        ],
    });

    renderPassEncoder.setPipeline(pipeline);
    renderPassEncoder.setBindGroup(0, bindGroup);
    renderPassEncoder.setVertexBuffer(0, positionBuffer);
    renderPassEncoder.setVertexBuffer(1, colorBuffer);
    renderPassEncoder.setIndexBuffer(indexBuffer, "uint16");
    renderPassEncoder.drawIndexed(wireframeIndices.length);
    renderPassEncoder.end();

    device.queue.submit([commandEncoder.finish()]);
}
