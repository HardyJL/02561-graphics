"use strict";
window.onload = function () {
  main();
};

async function initWebGPU(canvas) {
  if (!navigator.gpu) {
    throw new Error("WebGPU is not supported by your browser.");
  }

  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) {
    throw new Error("Failed to request WebGPU adapter.");
  }

  const device = await adapter.requestDevice();
  const context = canvas.getContext("webgpu");
  const format = navigator.gpu.getPreferredCanvasFormat();

  context.configure({
    device,
    format,
    alphaMode: "opaque",
  });

  return { device, context, format };
}

function createGPUBuffer(device, data, usage) {
  const buffer = device.createBuffer({
    size: data.byteLength,
    usage,
  });
  device.queue.writeBuffer(buffer, 0, data);
  return buffer;
}

async function loadShaderModule(device, scriptId) {
  const scriptElement = document.getElementById(scriptId);
  if (!scriptElement) {
    throw new Error(`Shader script element with id '${scriptId}' not found.`);
  }

  const response = await fetch(scriptElement.src, { cache: "reload" });
  if (!response.ok) {
    throw new Error(
      `Failed to load WGSL shader file from ${scriptElement.src}`,
    );
  }

  const wgslSource = await response.text();
  return device.createShaderModule({ code: wgslSource });
}

async function main() {
  const canvas = document.getElementById("my-canvas");
  if (!canvas) {
    console.error("Canvas element '#my-canvas' not found.");
    return;
  }

  const { device, context, format } = await initWebGPU(canvas);

  const cubePositions = [
    vec3(0, 0, 0),
    vec3(1, 0, 0),
    vec3(1, 1, 0),
    vec3(0, 1, 0),
    vec3(0, 0, 1),
    vec3(1, 0, 1),
    vec3(1, 1, 1),
    vec3(0, 1, 1),
  ];

  const wireframeIndices = new Uint16Array([
    0,
    1,
    1,
    2,
    2,
    3,
    3,
    0,
    4,
    5,
    5,
    6,
    6,
    7,
    7,
    4,
    0,
    4,
    1,
    5,
    2,
    6,
    3,
    7,
  ]);

  const vertexColors = Array.from({ length: cubePositions.length }, () =>
    vec4(0, 0, 0, 1),
  );

  const flatPositions = flatten(cubePositions);
  const flatColors = flatten(vertexColors);

  const positionBuffer = createGPUBuffer(
    device,
    flatPositions,
    GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  );

  const colorBuffer = createGPUBuffer(
    device,
    flatColors,
    GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
  );

  const indexBuffer = createGPUBuffer(
    device,
    wireframeIndices,
    GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
  );

  const positionBufferLayout = {
    arrayStride: sizeof["vec3"],
    attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }],
  };

  const colorBufferLayout = {
    arrayStride: sizeof["vec4"],
    attributes: [{ shaderLocation: 1, offset: 0, format: "float32x4" }],
  };

  const modelMatrix = translate(-0.5, -0.5, -0.5);

  const cameraEye = vec3(2, 2, 2);
  const cameraTarget = vec3(0, 0, 0);
  const cameraUp = vec3(0, 1, 0);
  const viewMatrix = lookAt(cameraEye, cameraTarget, cameraUp);

  const rawProjMatrix = ortho(-1.2, 1.2, -1.2, 1.2, -5, 5);
  const webGpuDepthCorrection = mat4(
    1,
    0,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    0.5,
    0.5,
    0,
    0,
    0,
    1,
  );
  const projectionMatrix = mult(webGpuDepthCorrection, rawProjMatrix);

  const mvpMatrix = mult(projectionMatrix, mult(viewMatrix, modelMatrix));

  const uniformBuffer = createGPUBuffer(
    device,
    flatten(mvpMatrix),
    GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  );

  const shaderModule = await loadShaderModule(device, "wgsl");

  const renderPipeline = device.createRenderPipeline({
    layout: "auto",
    vertex: {
      module: shaderModule,
      entryPoint: "main_vs",
      buffers: [positionBufferLayout, colorBufferLayout],
    },
    fragment: {
      module: shaderModule,
      entryPoint: "main_fs",
      targets: [{ format }],
    },
    primitive: {
      topology: "line-list",
    },
  });

  const uniformBindGroup = device.createBindGroup({
    layout: renderPipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
  });

  const backgroundColor = { r: 0.3921, g: 0.5843, b: 0.9294, a: 1.0 };

  const commandEncoder = device.createCommandEncoder();
  const renderPassEncoder = commandEncoder.beginRenderPass({
    colorAttachments: [
      {
        view: context.getCurrentTexture().createView(),
        loadOp: "clear",
        storeOp: "store",
        clearValue: backgroundColor,
      },
    ],
  });

  renderPassEncoder.setPipeline(renderPipeline);
  renderPassEncoder.setBindGroup(0, uniformBindGroup);
  renderPassEncoder.setVertexBuffer(0, positionBuffer);
  renderPassEncoder.setVertexBuffer(1, colorBuffer);
  renderPassEncoder.setIndexBuffer(indexBuffer, "uint16");
  renderPassEncoder.drawIndexed(wireframeIndices.length);
  renderPassEncoder.end();

  device.queue.submit([commandEncoder.finish()]);
}

window.addEventListener("DOMContentLoaded", () => {
  main().catch((err) => {
    console.error("Error running WebGPU application:", err);
  });
});
