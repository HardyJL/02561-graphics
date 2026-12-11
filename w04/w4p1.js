"use strict";

function edgeKey(i, j) {
    return i < j ? `${i}_${j}` : `${j}_${i}`;
}

function subdivideOnce(positions, indices) {
    const newPositions = positions.slice();
    const newIndices = [];
    const cache = new Map();

    function getMid(i0, i1) {
        const key = edgeKey(i0, i1);
        if (cache.has(key)) return cache.get(key);

        const midpoint = normalize(add(newPositions[i0], newPositions[i1]));
        const index = newPositions.length;
        newPositions.push(midpoint);
        cache.set(key, index);
        return index;
    }

    for (let triangleIndex = 0; triangleIndex < indices.length; triangleIndex += 3) {
        const i0 = indices[triangleIndex + 0];
        const i1 = indices[triangleIndex + 1];
        const i2 = indices[triangleIndex + 2];

        const a = getMid(i0, i1);
        const b = getMid(i1, i2);
        const c = getMid(i2, i0);

        newIndices.push(i0, a, c, a, i1, b, c, b, i2, a, b, c);
    }

    return { positions: newPositions, indices: new Uint32Array(newIndices) };
}

function buildSphere(level, basePositions, baseIndices) {
    let position = basePositions.slice();
    let indices = new Uint32Array(baseIndices);

    for (let k = 0; k < level; k++) {
        const subdivision = subdivideOnce(position, indices);
        position = subdivision.positions;
        indices = subdivision.indices;
    }
    return { positions: position, indices: indices };
}

function maxCounts(maxLevel) {
    const power = 4 ** maxLevel;
    const maxVertexCount = 2 * power + 2;
    const maxIndexCount = 12 * power;
    return { maxVertexCount, maxIndexCount };
}

window.onload = function () {
    main();
};
async function main() {
    const graphicsProcessingUnit = navigator.gpu;
    const adapter = await graphicsProcessingUnit.requestAdapter({
        powerPreference: "high-performance",
    });
    const device = await adapter.requestDevice();

    const canvas = document.getElementById("my-canvas");
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

    context.configure({
        device,
        format: canvasFormat,
        alphaMode: "opaque",
    });

    const M_SQRT2 = Math.sqrt(2.0);
    const M_SQRT6 = Math.sqrt(6.0);

    const basePositions = [
        vec3(0.0, 0.0, 1.0),
        vec3(0.0, (2.0 * M_SQRT2) / 3.0, -1.0 / 3.0),
        vec3(-M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
        vec3(M_SQRT6 / 3.0, -M_SQRT2 / 3.0, -1.0 / 3.0),
    ].map((vertex) => normalize(vertex));

    const baseIndices = new Uint32Array([0, 1, 2, 0, 3, 1, 1, 3, 2, 0, 2, 3]);

    const maxSubdivisions = 8;
    let subdivisions = 0;

    const valueText = document.getElementById("value");
    valueText.textContent = subdivisions;

    const { maxVertexCount, maxIndexCount } = maxCounts(maxSubdivisions);

    const maxVertexBytes = maxVertexCount * 3 * 4;
    const maxIndexBytes = maxIndexCount * 4;

    const positionBuffer = device.createBuffer({
        size: maxVertexBytes,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });

    const indexBuffer = device.createBuffer({
        size: maxIndexBytes,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });

    const positionBufferLayout = {
        arrayStride: sizeof["vec3"],
        attributes: [
            {
                format: "float32x3",
                offset: 0,
                shaderLocation: 0,
            },
        ],
    };

    const depthFormat = "depth24plus";
    let depthTexture = device.createTexture({
        size: { width: canvas.width, height: canvas.height },
        format: depthFormat,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const backgroundColor = vec4(0.3921, 0.5843, 0.9294, 1.0);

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

    let P = perspective(45, canvas.width / canvas.height, 0.1, 100.0);
    P = mult(depthCorrectionMatrix, P);

    const eye = vec3(0, 0, -4);
    const V = lookAt(eye, vec3(0, 0, 0), vec3(0, 1, 0));
    const M = mat4();

    const modelViewProjection = mult(P, mult(V, M));

    const uniformBuffer = device.createBuffer({
        size: sizeof["mat4"],
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(uniformBuffer, 0, flatten(modelViewProjection));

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
            buffers: [positionBufferLayout],
        },
        fragment: {
            module: shaderModule,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: { topology: "triangle-list" },
        depthStencil: {
            format: depthFormat,
            depthWriteEnabled: true,
            depthCompare: "less",
        },
    });

    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
    });

    let positions = [];
    let indices = new Uint32Array([]);

    function updateMeshAndUpload() {
        const mesh = buildSphere(subdivisions, basePositions, baseIndices);
        positions = mesh.positions;
        indices = mesh.indices;

        device.queue.writeBuffer(positionBuffer, 0, flatten(positions));
        device.queue.writeBuffer(indexBuffer, 0, indices);
    }

    function render() {
        const commandEncoder = device.createCommandEncoder();

        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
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

    document.getElementById("plus").onclick = () => {
        if (subdivisions < maxSubdivisions) {
            subdivisions++;
            valueText.textContent = subdivisions;
            updateMeshAndUpload();
            requestAnimationFrame(render);
        }
    };

    document.getElementById("minus").onclick = () => {
        if (subdivisions > 0) {
            subdivisions--;
            valueText.textContent = subdivisions;
            updateMeshAndUpload();
            requestAnimationFrame(render);
        }
    };

    updateMeshAndUpload();
    render();
}
