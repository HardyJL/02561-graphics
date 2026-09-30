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
        device: device,
        format: canvasFormat,
    });

    // A point is 1 pixel in Webgpu using tringles to draw larger points
    function add_point(array, point, size) {
        const offset = size / 2;
        var point_coords = [
            vec2(point[0] - offset, point[1] - offset),
            vec2(point[0] + offset, point[1] - offset),
            vec2(point[0] - offset, point[1] + offset),
        ];
        array.push.apply(array, point_coords);
    }

    // Creating a buffer and conneting it to location 0 in the vertex shader
    const point_size = 20 * (2 / canvas.height);

    let bytelength = 5 * sizeof["vec4"]; // Buffers are allocated in vec4 chunks
    let uniforms = new ArrayBuffer(bytelength);
    const uniformBuffer = device.createBuffer({
        size: uniforms.byteLength,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    var radius = 0.5;
    var points = 200;

    const center = vec2(0.0, 0.0);
    const white = vec3(1.0, 1.0, 1.0);

    var positions = [center];
    var colors = [white];

    for (let i = 0; i <= points; i++) {
        var angle = (2 * Math.PI * i) / points;
        var x = radius * Math.cos(angle);
        var y = radius * Math.sin(angle);
        var circle_pos = vec2(x, y);
        positions.push(circle_pos, center, circle_pos);
        colors.push(white, white, white);
    }
    positions.pop();
    colors.pop();
    const positionBuffer = device.createBuffer({
        size: flatten(positions).byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(
        positionBuffer,
        /*bufferOffset=*/ 0,
        flatten(positions),
    );

    const positionBufferLayout = {
        arrayStride: sizeof["vec2"],
        attributes: [
            {
                format: "float32x2",
                offset: 0,
                shaderLocation: 0, // Position, see vertex shader
            },
        ],
    };

    const colorBuffer = device.createBuffer({
        size: flatten(colors).byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(colorBuffer, /*bufferOffset=*/ 0, flatten(colors));
    const colorBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [
            {
                format: "float32x3",
                offset: 0,
                shaderLocation: 1, // color, see vertex shader
            },
        ],
    };

    // Rendering Pipeline
    const wgslfile = document.getElementById("wgsl").src;
    const wgslcode = await fetch(wgslfile, { cache: "reload" }).then((r) =>
        r.text(),
    );
    const wgsl = device.createShaderModule({
        code: wgslcode,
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
    var speed = 0.005;
    function animate() {
        render();
        requestAnimationFrame(animate);
    }
    animate();
    function render() {
        if (offset > 1.0 - radius || offset < -1.0 + radius) {
            speed = -speed;
        }
        offset += speed;
        device.queue.writeBuffer(uniformBuffer, 0, new Float32Array([offset]));

        // Create a render pass in a command buffer and submit it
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

        // Render pass commands to set the pipeline and the vertex buffer and to draw the contents of the vertex buffer
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.setVertexBuffer(0, positionBuffer);
        pass.setVertexBuffer(1, colorBuffer);
        pass.draw(positions.length);
        pass.end();
        device.queue.submit([encoder.finish()]);
    }
}
