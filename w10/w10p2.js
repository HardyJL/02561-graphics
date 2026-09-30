"use strict";

function setupInputListeners(onchange) {
    document.getElementById("emitted-radiance").oninput = onchange;
    document.getElementById("ambient-radiance").oninput = onchange;
    document.getElementById("diffuse").oninput = onchange;
    document.getElementById("specular").oninput = onchange;
    document.getElementById("shininess").oninput = onchange;
}

function getOptions() {
    const emittedRadianceSlider = document.getElementById("emitted-radiance");
    const ambientRadianceSlider = document.getElementById("ambient-radiance");
    const diffuseSlider = document.getElementById("diffuse");
    const specularSlider = document.getElementById("specular");
    const shininessSlider = document.getElementById("shininess");

    return {
        emittedRadiance: parseFloat(emittedRadianceSlider.value),
        ambientRadiance: parseFloat(ambientRadianceSlider.value),
        diffuse: parseFloat(diffuseSlider.value),
        specular: parseFloat(specularSlider.value),
        shininess: parseFloat(shininessSlider.value),
    };
}

async function main() {
    const graphicsProcessingUnit = navigator.gpu;
    const adapter = await graphicsProcessingUnit.requestAdapter();
    const device = await adapter.requestDevice();
    const canvas = document.getElementById("my-canvas");
    const context = canvas.getContext("webgpu");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    context.configure({
        device: device,
        format: canvasFormat,
    });

    const objectFilename = "../assets/suzanne.obj";
    const objectData = await readOBJFile(objectFilename, 1.0, true);

    const positions = objectData.vertices;
    const positionBuffer = device.createBuffer({
        size: sizeof["vec4"] * positions.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const positionBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [
            {
                format: "float32x4",
                offset: 0,
                shaderLocation: 0,
            },
        ],
    };
    device.queue.writeBuffer(positionBuffer, 0, flatten(positions));

    const colors = objectData.colors;
    const colorBuffer = device.createBuffer({
        size: sizeof["vec4"] * colors.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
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
    device.queue.writeBuffer(colorBuffer, 0, flatten(colors));

    const normals = objectData.normals;
    const normalBuffer = device.createBuffer({
        size: sizeof["vec4"] * normals.length,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    const normalBufferLayout = {
        arrayStride: sizeof["vec4"],
        attributes: [
            {
                format: "float32x4",
                offset: 0,
                shaderLocation: 2,
            },
        ],
    };
    device.queue.writeBuffer(normalBuffer, 0, flatten(normals));

    const indices = objectData.indices;
    const indexBuffer = device.createBuffer({
        size: sizeof["vec4"] * indices.length,
        usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(indexBuffer, 0, indices);

    const uniformBuffer = device.createBuffer({
        size: 4 * 8 + sizeof["mat4"],
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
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

    const M = mult(translate(0, -0.5, 0), scalem(0.8, 0.8, 0.8));

    let projection = perspective(45, canvas.width / canvas.height, 0.1, 100);
    projection = mult(depthCorrectionMatrix, projection);

    const shaderFile = document.getElementById("wgsl").src;
    const shaderCode = await fetch(shaderFile, { cache: "reload" }).then((response) =>
        response.text(),
    );
    const shaderModule = device.createShaderModule({ code: shaderCode });

    const multisampleCount = 4;

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: shaderModule,
            entryPoint: "main_vs",
            buffers: [
                positionBufferLayout,
                colorBufferLayout,
                normalBufferLayout,
            ],
        },
        fragment: {
            module: shaderModule,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: {
            topology: "triangle-list",
            frontFace: "ccw",
            cullMode: "back",
        },
        multisample: { count: multisampleCount },
        depthStencil: {
            depthWriteEnabled: true,
            depthCompare: "less",
            format: "depth24plus",
        },
    });

    const multisampleTexture = device.createTexture({
        size: { width: canvas.width, height: canvas.height },
        format: canvasFormat,
        sampleCount: multisampleCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });

    const depthTexture = device.createTexture({
        size: { width: canvas.width, height: canvas.height },
        format: "depth24plus",
        sampleCount: multisampleCount,
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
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

    const eyeZ = 4;
    const lookAtTarget = vec3(0, 0, 0);
    const up = vec3(0, 1, 0);
    const z = subtract(vec3(0, 0, eyeZ), lookAtTarget);

    let previousSpherePoint;
    let rotationQuaternion = new Quaternion();
    rotationQuaternion = rotationQuaternion.make_rot_vec2vec(vec3(0, 0, 1), normalize(z));
    let incrementQuaternion = new Quaternion();

    let isDragging = false;

    canvas.addEventListener("touchstart", function (event) {
        event.preventDefault();
        if (event.targetTouches.length === 1) {
            var touch = event.targetTouches[0];
            canvas.dispatchEvent(
                new MouseEvent("mousedown", {
                    button: 0,
                    bubbles: true,
                    cancelable: true,
                    clientX: touch.clientX,
                    clientY: touch.clientY,
                }),
            );
            this.addEventListener("touchmove", roll, false);
            this.addEventListener("touchend", release, false);
            function roll(event) {
                touch = event.targetTouches[0];
                canvas.dispatchEvent(
                    new MouseEvent("mousemove", {
                        bubbles: true,
                        cancelable: true,
                        clientX: touch.clientX,
                        clientY: touch.clientY,
                    }),
                );
            }
            function release() {
                canvas.dispatchEvent(
                    new MouseEvent("mouseup", {
                        bubbles: true,
                        cancelable: true,
                        clientX: touch.clientX,
                        clientY: touch.clientY,
                    }),
                );
                this.removeEventListener("touchmove", roll);
                this.removeEventListener("touchend", release);
            }
        }
    });

    function mapEventCoordsToSphere(event) {
        const boundingRectangle = event.target.getBoundingClientRect();
        const x = event.clientX - boundingRectangle.left;
        const y = event.clientY - boundingRectangle.top;

        const projectedX = (2 * x) / canvas.width - 1;
        const projectedY = 1 - (2 * y) / canvas.height;

        return normalize(orthographicHyperbolicMapping(projectedX, projectedY));
    }

    function orthographicHyperbolicMapping(projectedX, projectedY) {
        const distance = Math.sqrt(projectedX * projectedX + projectedY * projectedY);
        if (distance < 1.0 / Math.SQRT2) {
            return vec3(projectedX, projectedY, Math.sqrt(1.0 - distance * distance));
        } else {
            return vec3(projectedX, projectedY, 1.0 / (2.0 * distance));
        }
    }

    canvas.addEventListener("mousedown", function (event) {
        previousSpherePoint = mapEventCoordsToSphere(event);
        isDragging = true;
    });

    canvas.addEventListener("mousemove", function (event) {
        if (!isDragging) return;
        event.preventDefault();

        const currentSpherePoint = mapEventCoordsToSphere(event);

        incrementQuaternion.make_rot_vec2vec(currentSpherePoint, previousSpherePoint);
        rotationQuaternion = rotationQuaternion.multiply(incrementQuaternion);
        previousSpherePoint = currentSpherePoint;

        requestAnimationFrame(render);
    });

    canvas.addEventListener("mouseup", function (event) {
        isDragging = false;
    });

    canvas.addEventListener("mouseleave", function (event) {
        isDragging = false;
    });

    function render() {
        const {
            emittedRadiance,
            ambientRadiance,
            diffuse,
            specular,
            shininess,
        } = getOptions();

        const eye = add(rotationQuaternion.apply(vec3(0, 0, eyeZ)), lookAtTarget);
        const upRotated = rotationQuaternion.apply(up);

        const V = lookAt(eye, lookAtTarget, upRotated);
        const modelViewProjection = mult(projection, mult(V, M));

        const uniformFloats = new Float32Array([
            ...flatten(eye),
            emittedRadiance,
            ambientRadiance,
            diffuse,
            specular,
            shininess,
        ]);
        device.queue.writeBuffer(uniformBuffer, 0, uniformFloats);
        device.queue.writeBuffer(uniformBuffer, 4 * 8, flatten(modelViewProjection));

        const commandEncoder = device.createCommandEncoder();
        const renderPass = commandEncoder.beginRenderPass({
            colorAttachments: [
                {
                    view: multisampleTexture.createView(),
                    resolveTarget: context.getCurrentTexture().createView(),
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
        renderPass.setIndexBuffer(indexBuffer, "uint32");
        renderPass.setVertexBuffer(0, positionBuffer);
        renderPass.setVertexBuffer(1, colorBuffer);
        renderPass.setVertexBuffer(2, normalBuffer);
        renderPass.setBindGroup(0, bindGroup);
        renderPass.drawIndexed(indices.length);

        renderPass.end();
        device.queue.submit([commandEncoder.finish()]);
    }

    setupInputListeners(() => {
        requestAnimationFrame(render);
    });
    render();
}

window.onload = function () {
    main();
};
