"use strict";
window.onload = function () {
    main();
};
async function main() {
    const graphicsProcessingUnit = navigator.gpu;
    const adapter = await graphicsProcessingUnit.requestAdapter();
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

    const clearButton = document.getElementById("clearButton");
    const clearMenu = document.getElementById("clearMenu");
    const colorsMenu = document.getElementById("colorMenu");
    const pointModeButton = document.getElementById("pointModeButton");
    const triangleModeButton = document.getElementById("triangleModeButton");
    const circleModeButton = document.getElementById("circleModeButton");

    clearButton.addEventListener("click", clearHandler);
    pointModeButton.addEventListener("click", function () {
        mode = 0;
        recordedPoints = [];
    });
    triangleModeButton.addEventListener("click", function () {
        mode = 1;
        recordedPoints = [];
    });
    circleModeButton.addEventListener("click", function () {
        mode = 2;
        recordedPoints = [];
    });

    context.configure({
        device,
        format: canvasFormat,
    });

    function addPoint(array, point, size) {
        const offset = size / 2;
        const pointCoordinates = [
            vec2(point[0] - offset, point[1] - offset),
            vec2(point[0] + offset, point[1] - offset),
            vec2(point[0] - offset, point[1] + offset),
            vec2(point[0] - offset, point[1] + offset),
            vec2(point[0] + offset, point[1] - offset),
            vec2(point[0] + offset, point[1] + offset),
        ];
        array.push.apply(array, pointCoordinates);
        return pointCoordinates.length;
    }

    function addCircle(
        positionArray,
        colorArray,
        center,
        radius,
        color,
        numberOfSegments = 100,
    ) {
        for (let i = 0; i < numberOfSegments; i++) {
            const angle1 = (2 * Math.PI * i) / numberOfSegments;
            const angle2 = (2 * Math.PI * (i + 1)) / numberOfSegments;
            const point1 = vec2(
                center[0] + radius * Math.cos(angle1),
                center[1] + radius * Math.sin(angle1),
            );
            const point2 = vec2(
                center[0] + radius * Math.cos(angle2),
                center[1] + radius * Math.sin(angle2),
            );
            positionArray.push(center, point1, point2);
            colorArray.push(color, color, color);
        }
    }

    const pointSize = 20 * (2 / canvas.height);
    let positions = [];
    let pointColors = [];

    function clickHandler(event) {
        const boundingRectangle = event.target.getBoundingClientRect();
        const x = (event.clientX - boundingRectangle.left) / boundingRectangle.width;
        const y = (event.clientY - boundingRectangle.top) / boundingRectangle.height;

        const mousePosition = vec2(2 * x - 1, 1 - 2 * y);
        const selectedColor = colors[colorsMenu.selectedIndex];
        const color = vec4(
            selectedColor.r,
            selectedColor.g,
            selectedColor.b,
            selectedColor.a,
        );

        if (mode === 0) {
            const numberOfVertices = addPoint(positions, mousePosition, pointSize);
            for (let i = 0; i < numberOfVertices; i++) {
                pointColors.push(color);
            }
        } else if (mode === 1) {
            if (recordedPoints.length < 2) {
                const numberOfVertices = addPoint(positions, mousePosition, pointSize);
                for (let i = 0; i < numberOfVertices; i++) {
                    pointColors.push(color);
                }
                recordedPoints.push(mousePosition);
            } else {
                positions.splice(-12);
                pointColors.splice(-12);

                positions.push(recordedPoints[0], recordedPoints[1], mousePosition);
                pointColors.push(color, color, color);

                recordedPoints = [];
            }
        } else if (mode === 2) {
            if (recordedPoints.length < 1) {
                const numberOfVertices = addPoint(positions, mousePosition, pointSize);
                for (let i = 0; i < numberOfVertices; i++) {
                    pointColors.push(color);
                }
                recordedPoints.push(mousePosition);
            } else {
                positions.splice(-6);
                pointColors.splice(-6);

                const center = recordedPoints[0];
                const radius = Math.hypot(
                    mousePosition[0] - center[0],
                    mousePosition[1] - center[1],
                );
                addCircle(positions, pointColors, center, radius, color);

                recordedPoints = [];
            }
        }
        render();
    }

    function clearHandler(event) {
        positions = [];
        pointColors = [];
        recordedPoints = [];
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

    const shaderModule = device.createShaderModule({
        code: document.getElementById("wgsl").text,
    });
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

        const commandEncoder = device.createCommandEncoder();
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: colors[colorsIndex],
                },
            ],
        });

        renderPass.setPipeline(pipeline);
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setVertexBuffer(1, colorBuffer);
        renderPass.draw(positions.length);
        renderPass.end();
        device.queue.submit([commandEncoder.finish()]);
    }
    render();
}
