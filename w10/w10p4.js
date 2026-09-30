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

function getCameraMode() {
    const cameraModeSelect = document.getElementById("camera-mode");
    return cameraModeSelect.value ?? "orbit";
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

    let eyeZ = 4;
    let panX = 0;
    let panY = 0;
    const lookAtTarget = vec3(0, 0, 0);
    const up = vec3(0, 1, 0);
    const z = subtract(vec3(0, 0, eyeZ), lookAtTarget);

    let lastY;
    let lastX;
    const dollySpeed = 0.01;
    const panSpeed = 0.01;

    let lastSpherePoint;
    let rotationQuaternion = new Quaternion();
    rotationQuaternion = rotationQuaternion.make_rot_vec2vec(vec3(0, 0, 1), normalize(z));
    let incrementQuaternion = new Quaternion();

    let isDragging = false;
    let spin = false;
    let lastMoveTime = 0;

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
        const projectedX =
            (2 * (event.clientX - boundingRectangle.left)) / canvas.width - 1;
        const projectedY =
            (2 * (canvas.height - (event.clientY - boundingRectangle.top))) /
                canvas.height -
            1;
        return normalize(
            orthographicHyperbolicMapping(projectedX, projectedY),
        );
    }

    function orthographicHyperbolicMapping(projectedX, projectedY) {
        const distance = Math.sqrt(
            projectedX * projectedX + projectedY * projectedY,
        );
        return vec3(
            projectedX,
            projectedY,
            distance < 1 / Math.SQRT2
                ? Math.sqrt(1 - distance * distance)
                : 1 / (2 * distance),
        );
    }

    canvas.addEventListener("mousedown", function (event) {
        spin = false;
        incrementQuaternion = new Quaternion();

        const boundingRectangle = canvas.getBoundingClientRect();
        if (
            event.clientX < boundingRectangle.left ||
            event.clientX > boundingRectangle.right ||
            event.clientY < boundingRectangle.top ||
            event.clientY > boundingRectangle.bottom
        ) {
            return;
        }

        const mode = getCameraMode();
        if (mode === "orbit") {
            lastSpherePoint = mapEventCoordsToSphere(event);
        } else if (mode === "dolly") {
            lastY = event.clientY;
        } else if (mode === "pan") {
            lastY = event.clientY;
            lastX = event.clientX;
        }
        isDragging = true;
    });

    canvas.addEventListener("mousemove", function (event) {
        if (!isDragging) return;
        event.preventDefault();

        lastMoveTime = Date.now();
        const mode = getCameraMode();

        if (mode === "orbit") {
            const currentSpherePoint = mapEventCoordsToSphere(event);
            incrementQuaternion.make_rot_vec2vec(currentSpherePoint, lastSpherePoint);
            rotationQuaternion = rotationQuaternion.multiply(incrementQuaternion);
            lastSpherePoint = currentSpherePoint;
        } else if (mode === "dolly") {
            const deltaY = event.clientY - lastY;
            lastY = event.clientY;
            eyeZ += deltaY * dollySpeed;
            eyeZ = Math.max(0.1, eyeZ);
        } else if (mode === "pan") {
            const deltaX = event.clientX - lastX;
            const deltaY = event.clientY - lastY;

            lastX = event.clientX;
            lastY = event.clientY;

            panX -= deltaX * panSpeed;
            panY += deltaY * panSpeed;
        }
    });

    canvas.addEventListener("mouseup", function (event) {
        isDragging = false;
        const currentTime = Date.now();
        if (getCameraMode() === "orbit" && currentTime - lastMoveTime < 100) {
            spin = true;
        } else {
            spin = false;
            incrementQuaternion = new Quaternion();
        }
    });

    canvas.addEventListener("mouseleave", function (event) {
        isDragging = false;
    });

    function render() {
        requestAnimationFrame(render);

        const {
            emittedRadiance,
            ambientRadiance,
            diffuse,
            specular,
            shininess,
        } = getOptions();

        if (spin) {
            rotationQuaternion = rotationQuaternion.multiply(incrementQuaternion);
        }

        const scaledPanX = scale(
            panX,
            rotationQuaternion.apply(vec3(1, 0, 0)),
        );
        const scaledPanY = scale(
            panY,
            rotationQuaternion.apply(vec3(0, 1, 0)),
        );
        const center = add(lookAtTarget, add(scaledPanX, scaledPanY));

        const eye = add(center, rotationQuaternion.apply(vec3(0, 0, eyeZ)));
        const upRotated = rotationQuaternion.apply(up);

        const V = lookAt(eye, center, upRotated);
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

    render();
    setupInputListeners(() => {});
}

window.onload = function () {
    main();
};
