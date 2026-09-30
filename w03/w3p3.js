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

    const positions = [
        vec3(0, 0, 1),
        vec3(0, 1, 1),
        vec3(1, 1, 1),
        vec3(1, 0, 1),
        vec3(0, 0, 0),
        vec3(0, 1, 0),
        vec3(1, 1, 0),
        vec3(1, 0, 0),
    ];

    const wireframeIndices = new Uint32Array([
        0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7,
    ]);

    const positionBuffer = device.createBuffer({
        size: sizeof["vec3"] * positions.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));

    const positionBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
    };

    const colors = Array.from({ length: positions.length }, () =>
        vec4(0, 0, 0, 1),
    );
    const colorBuffer = device.createBuffer({
        size: sizeof["vec4"] * colors.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(colorBuffer, 0, flatten(colors));

    const colorBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [{ shaderLocation: 1, offset: 0, format: "float32x4" }],
    };

    const indexBuffer = device.createBuffer({
        size: wireframeIndices.byteLength,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indexBuffer, 0, wireframeIndices);

    const backgroundColor = vec4(0.3921, 0.5843, 0.9294, 1.0);

    const depthCorrectionMatrix = mat4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

    const centerTranslation = translate(-0.5, -0.5, -0.5);

    const modelMatrixOne = mult(translate(0, 0, 4), centerTranslation);
    const modelMatrixTwo = mult(translate(2, 0, 4), centerTranslation);
    const modelMatrixThree = mult(
        translate(-2, 0, 4),
        mult(rotateY(40), mult(rotateX(30), centerTranslation)),
    );
    const models = [modelMatrixOne, modelMatrixTwo, modelMatrixThree];

    let P = perspective(45, canvas.width / canvas.height, 0.1, 6.0);
    P = mult(depthCorrectionMatrix, P);

    const V = lookAt(vec3(0, 0, 0), vec3(0, 0, 1), vec3(0, 1, 0));

    const modelViewProjections = models.map((M) => mult(P, mult(V, M)));

    const uniformBuffer = device.createBuffer({
        size: sizeof["mat4"] * modelViewProjections.length,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    for (let i = 0; i < modelViewProjections.length; i++) {
        device.queue.writeBuffer(
            uniformBuffer,
            sizeof["mat4"] * i,
            flatten(modelViewProjections[i]),
        );
    }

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
            buffers: [positionBufferLayout, colorBufferLayout],
        },
        fragment: {
            module: shaderModule,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: { topology: "line-list" },
    });

    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
    });

    function render() {
        const commandEncoder = device.createCommandEncoder();
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: { r: backgroundColor[0], g: backgroundColor[1], b: backgroundColor[2], a: backgroundColor[3] },
                },
            ],
        });

        renderPass.setPipeline(pipeline);
        renderPass.setBindGroup(0, bindGroup);
        renderPass.setIndexBuffer(indexBuffer, "uint32");
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setVertexBuffer(1, colorBuffer);

        renderPass.drawIndexed(wireframeIndices.length, modelViewProjections.length);

        renderPass.end();
        device.queue.submit([commandEncoder.finish()]);
    }

    render();
}
