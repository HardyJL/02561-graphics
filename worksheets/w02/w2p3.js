"use strict";
window.onload = function () {
    main();
};
async function main() {
    const gpu = navigator.gpu;
    const adapter = await gpu.requestAdapter();
    const device = await adapter.requestDevice();
    const canvas = document.getElementById("my-canvas");
    canvas.addEventListener("click", clickHandler);
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

    const colors = [
        { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
        { r: 1.0, g: 0.0, b: 0.0, a: 1.0 },
        { r: 1.0, g: 1.0, b: 0.0, a: 1.0 },
        { r: 0.0, g: 1.0, b: 0.0, a: 1.0 },
        { r: 0.0, g: 0.0, b: 1.0, a: 1.0 },
        { r: 1.0, g: 0.0, b: 1.0, a: 1.0 },
        { r: 0.0, g: 1.0, b: 1.0, a: 1.0 },
        { r: 0.3921, g: 0.5843, b: 0.9294, a: 1.0 },
    ];

    let colorsIndex = 7;

    let mode = 0;
    let recordedPoints = [];
    let recordedColors = [];

    const clearButton = document.getElementById("clearButton");
    const clearMenu = document.getElementById("clearMenu");
    const colorsMenu = document.getElementById("colorMenu");
    const pointModeButton = document.getElementById("pointModeButton");
    const triangleModeButton = document.getElementById("triangleModeButton");

    clearButton.addEventListener("click", clearHandler);
    pointModeButton.addEventListener("click", function () {
        mode = 0;
        recordedPoints = [];
        recordedColors = [];
    });
    triangleModeButton.addEventListener("click", function () {
        mode = 1;
        recordedPoints = [];
        recordedColors = [];
    });

    context.configure({
        device,
        format: canvasFormat,
    });

    function addPoint(array, point, size) {
        const offset = size / 2;
        const pointCoords = [
            vec2(point[0] - offset, point[1] - offset),
            vec2(point[0] + offset, point[1] - offset),
            vec2(point[0] - offset, point[1] + offset),
            vec2(point[0] - offset, point[1] + offset),
            vec2(point[0] + offset, point[1] - offset),
            vec2(point[0] + offset, point[1] + offset),
        ];
        array.push.apply(array, pointCoords);
        return pointCoords.length;
    }

    const pointSize = 20 * (2 / canvas.height);
    let positions = [];
    let pointColors = [];

    function clickHandler(ev) {
        const bounding = ev.target.getBoundingClientRect();
        const x = (ev.clientX - bounding.left) / bounding.width;
        const y = (ev.clientY - bounding.top) / bounding.height;

        const mousepos = vec2(2 * x - 1, 1 - 2 * y);
        const selectedColor = colors[colorsMenu.selectedIndex];
        const c = vec4(
            selectedColor.r,
            selectedColor.g,
            selectedColor.b,
            selectedColor.a,
        );

        if (mode === 0) {
            const numVerts = addPoint(positions, mousepos, pointSize);
            for (let i = 0; i < numVerts; i++) {
                pointColors.push(c);
            }
        } else {
            if (recordedPoints.length < 2) {
                const numVerts = addPoint(positions, mousepos, pointSize);
                for (let i = 0; i < numVerts; i++) {
                    pointColors.push(c);
                }
                recordedPoints.push(mousepos);
                recordedColors.push(c);
            } else {
                positions.splice(-12);
                pointColors.splice(-12);

                positions.push(recordedPoints[0], recordedPoints[1], mousepos);
                pointColors.push(recordedColors[0], recordedColors[1], c);

                recordedPoints = [];
                recordedColors = [];
            }
        }
        render();
    }

    function clearHandler(ev) {
        positions = [];
        pointColors = [];
        recordedPoints = [];
        recordedColors = [];
        colorsIndex = clearMenu.selectedIndex;
        render();
    }

    let positionBuffer = device.createBuffer({
        size: flatten(positions).byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));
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

    const colorBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [
            {
                format: "float32x4",
                offset: 0,
                shaderLocation: 1,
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
            buffers: [positionBufferLayout, colorBufferLayout],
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
        device.queue.writeBuffer(positionBuffer, 0, flatten(positions));
        const colorBuffer = device.createBuffer({
            size: flatten(pointColors).byteLength,
            usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
        device.queue.writeBuffer(colorBuffer, 0, flatten(pointColors));

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: colors[colorsIndex],
                },
            ],
        });

        pass.setPipeline(pipeline);
        pass.setVertexBuffer(0, positionBuffer);
        pass.setVertexBuffer(1, colorBuffer);
        pass.draw(positions.length);
        pass.end();
        device.queue.submit([encoder.finish()]);
    }
    render();
}
