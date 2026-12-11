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
    }

    const pointSize = 20 * (2 / canvas.height);

    const byteLength = 5 * sizeof["vec4"];
    const uniforms = new ArrayBuffer(byteLength);
    const uniformBuffer = device.createBuffer({
        size: uniforms.byteLength,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const positions = [
        vec2(0.5, 0.0),
        vec2(-0.5, 0.0),
        vec2(0.0, 0.5),

        vec2(0.5, 0.0),
        vec2(-0.5, 0.0),
        vec2(0.0, -0.5),
    ];
    const positionBuffer = device.createBuffer({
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

    const colors = [
        vec3(1.0, 1.0, 1.0),
        vec3(1.0, 1.0, 1.0),
        vec3(1.0, 1.0, 1.0),

        vec3(1.0, 1.0, 1.0),
        vec3(1.0, 1.0, 1.0),
        vec3(1.0, 1.0, 1.0),
    ];

    const colorBuffer = device.createBuffer({
        size: flatten(colors).byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(colorBuffer, 0, flatten(colors));
    const colorBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [
            {
                format: "float32x3",
                offset: 0,
                shaderLocation: 1,
            },
        ],
    };

    const shaderFile = document.getElementById("wgsl").src;
    const shaderCode = await fetch(shaderFile, { cache: "reload" }).then((response) =>
        response.text(),
    );
    const shaderModule = device.createShaderModule({
        code: shaderCode,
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

    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            {
                binding: 0,
                resource: { buffer: uniformBuffer },
            },
        ],
    });

    let offset = 0.0;
    function animate() {
        render();
        requestAnimationFrame(animate);
    }
    animate();
    function render() {
        offset -= 0.01;
        device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([offset]));

        const commandEncoder = device.createCommandEncoder();
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: { r: 0.3921, g: 0.5843, b: 0.9294, a: 1.0 },
                },
            ],
        });

        renderPass.setPipeline(pipeline);
        renderPass.setBindGroup(0, bindGroup);
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setVertexBuffer(1, colorBuffer);
        renderPass.draw(positions.length);
        renderPass.end();
        device.queue.submit([commandEncoder.finish()]);
    }
}
