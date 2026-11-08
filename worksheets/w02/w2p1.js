"use strict";
window.onload = function () {
    main();
};
async function main() {
    const gpu = navigator.gpu;
    const adapter = await gpu.requestAdapter();
    const device = await adapter.requestDevice();
    const canvas = document.getElementById("my-canvas");
    canvas.addEventListener("click", click_handler);
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

    context.configure({
        device: device,
        format: canvasFormat,
    });

    function add_point(array, point, size) {
        const offset = size / 2;
        var point_coords = [
            vec2(point[0] - offset, point[1] - offset),
            vec2(point[0] + offset, point[1] - offset),
            vec2(point[0] - offset, point[1] + offset),
            vec2(point[0] - offset, point[1] + offset),
            vec2(point[0] + offset, point[1] - offset),
            vec2(point[0] + offset, point[1] + offset),
        ];
        array.push.apply(array, point_coords);
    }

    const point_size = 20 * (2 / canvas.height);
    var positions = [];

    function click_handler(ev) {
        const bounding = ev.target.getBoundingClientRect();
        const leftdif = bounding.left / canvas.width;
        const topdif = bounding.top / canvas.height;

        var mousepos = vec2(
            (2 * ev.clientX) / canvas.width - 1 - leftdif,
            (2 * (canvas.height - ev.clientY - 1)) / canvas.height - 1 + topdif,
        );
        add_point(positions, mousepos, point_size);
        render();
        console.log(mousepos);
    }
    var positionBuffer = device.createBuffer({
        size: flatten(positions).byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(
        positionBuffer,
        0,
        flatten(positions),
    );
    const positionBufferLayout = {
        arrayStride: sizeof["vec2"],
        attributes: [
            {
                format: "float32x2",
                offset: 0,
                shaderLocation: 0,
            },
        ],
    };

    const wgsl = device.createShaderModule({
        code: document.getElementById("wgsl").text,
    });
    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs",
            buffers: [positionBufferLayout],
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: { topology: "triangle-list" },
    });

    function render() {
        positionBuffer = device.createBuffer({
            size: flatten(positions).byteLength,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(
            positionBuffer,
             0,
            flatten(positions),
        );

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: { r: 0.3921, g: 0.5843, b: 0.9294, a: 1.0 },
                },
            ],
        });

        pass.setPipeline(pipeline);
        pass.setVertexBuffer(0, positionBuffer);
        pass.draw(positions.length);
        pass.end();
        device.queue.submit([encoder.finish()]);
    }
    render();
}
