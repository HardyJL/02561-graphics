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
        alphaMode: "opaque",
    });

    const positions = [
        vec3(0, 0, 0),
        vec3(1, 0, 0),
        vec3(1, 1, 0),
        vec3(0, 1, 0),
        vec3(0, 0, 1),
        vec3(1, 0, 1),
        vec3(1, 1, 1),
        vec3(0, 1, 1),
    ];

    const edgeIndices = new Uint16Array([
        0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7,
    ]);

    const colors = Array.from({ length: positions.length }, () =>
        vec4(0, 0, 0, 1),
    );

    const positionBuffer = device.createBuffer({
        size: flatten(positions).byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));

    const colorBuffer = device.createBuffer({
        size: flatten(colors).byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(colorBuffer, 0, flatten(colors));

    const indexBuffer = device.createBuffer({
        size: edgeIndices.byteLength,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indexBuffer, 0, edgeIndices);

    const positionBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
    };
    const colorBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [{ shaderLocation: 1, offset: 0, format: "float32x4" }],
    };

    let P = perspective(45, canvas.width / canvas.height, 0.1, 100.0);

    const depthCorrectionMatrix = mat4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    P = mult(depthCorrectionMatrix, P);

    const V = lookAt(vec3(0, 0, 0), vec3(0, 0, 1), vec3(0, 1, 0));

    const center = translate(-0.5, -0.5, -0.5);

    const scaleMatrix = scalem(1.35, 1.35, 1.35);
    const zDistance = 6.3;
    const xGap = 3.1;
    const yLift = 0.1;

    const modelMatrixThree = mult(
        translate(-xGap, yLift, zDistance),
        mult(rotateY(-45), mult(rotateX(35), mult(scaleMatrix, center))),
    );

    const modelMatrixOne = mult(translate(0, yLift, zDistance), mult(scaleMatrix, center));

    const modelMatrixTwo = mult(
        translate(+xGap, yLift, zDistance),
        mult(rotateY(45), mult(scaleMatrix, center)),
    );

    const modelViewProjections = [
        mult(P, mult(V, modelMatrixThree)),
        mult(P, mult(V, modelMatrixOne)),
        mult(P, mult(V, modelMatrixTwo)),
    ];

    const uniformBuffer = device.createBuffer({
        size: sizeof["mat4"] * 3,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"] * 0,
        flatten(modelViewProjections[0]),
    );
    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"] * 1,
        flatten(modelViewProjections[1]),
    );
    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"] * 2,
        flatten(modelViewProjections[2]),
    );

    const shaderFile = document.getElementById("wgsl").src;
    const shaderCode = await fetch(shaderFile, { cache: "reload" }).then((response) =>
        response.text(),
    );
    const shader = device.createShaderModule({ code: shaderCode });

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shader,
            entryPoint: "main_vs",
            buffers: [positionBufferLayout, colorBufferLayout],
        },
        fragment: {
            module: shader,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: { topology: "line-list" },
    });

    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
    });

    const backgroundColor = vec4(0.3921, 0.5843, 0.9294, 1.0);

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
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setVertexBuffer(1, colorBuffer);
        renderPass.setIndexBuffer(indexBuffer, "uint16");
        renderPass.drawIndexed(edgeIndices.length, 3);

        renderPass.end();
        device.queue.submit([commandEncoder.finish()]);
    }

    render();
}
