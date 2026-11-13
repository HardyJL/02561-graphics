"use strict";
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

    const edgeIdx = new Uint16Array([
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
        size: edgeIdx.byteLength,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indexBuffer, 0, edgeIdx);

    const posLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
    };
    const colLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [{ shaderLocation: 1, offset: 0, format: "float32x4" }],
    };

    let P = perspective(45, canvas.width / canvas.height, 0.1, 100.0);

    const depthFix = mat4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    P = mult(depthFix, P);

    const V = lookAt(vec3(0, 0, 0), vec3(0, 0, 1), vec3(0, 1, 0));

    const center = translate(-0.5, -0.5, -0.5);

    const S = scalem(1.35, 1.35, 1.35);
    const zDist = 6.3;
    const xGap = 3.1;
    const yLift = 0.1;

    const MThree = mult(
        translate(-xGap, yLift, zDist),
        mult(rotateY(-45), mult(rotateX(35), mult(S, center))),
    );

    const MOne = mult(translate(0, yLift, zDist), mult(S, center));

    const MTwo = mult(
        translate(+xGap, yLift, zDist),
        mult(rotateY(45), mult(S, center)),
    );

    const MVP = [
        mult(P, mult(V, MThree)),
        mult(P, mult(V, MOne)),
        mult(P, mult(V, MTwo)),
    ];

    const uniformBuffer = device.createBuffer({
        size: sizeof["mat4"] * 3,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"] * 0,
        flatten(MVP[0]),
    );
    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"] * 1,
        flatten(MVP[1]),
    );
    device.queue.writeBuffer(
        uniformBuffer,
        sizeof["mat4"] * 2,
        flatten(MVP[2]),
    );

    const wgslFile = document.getElementById("wgsl").src;
    const wgslCode = await fetch(wgslFile, { cache: "reload" }).then((r) =>
        r.text(),
    );
    const shader = device.createShaderModule({ code: wgslCode });

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shader,
            entryPoint: "main_vs",
            buffers: [posLayout, colLayout],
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

    const bg = vec4(0.3921, 0.5843, 0.9294, 1.0);

    function render() {
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: { r: bg[0], g: bg[1], b: bg[2], a: bg[3] },
                },
            ],
        });

        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.setVertexBuffer(0, positionBuffer);
        pass.setVertexBuffer(1, colorBuffer);
        pass.setIndexBuffer(indexBuffer, "uint16");
        pass.drawIndexed(edgeIdx.length, 3);

        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    render();
}
