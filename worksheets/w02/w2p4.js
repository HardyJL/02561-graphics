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

  var colorsIndex = 7;

  var mode = 0;
  var recordedPoints = [];

  var clearButton = document.getElementById("clearButton");
  var clearMenu = document.getElementById("clearMenu");
  var colorsMenu = document.getElementById("colorMenu");
  var pointModeButton = document.getElementById("pointModeButton");
  var triangleModeButton = document.getElementById("triangleModeButton");
  var circleModeButton = document.getElementById("circleModeButton");

  clearButton.addEventListener("click", clear_handler);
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
    return point_coords.length;
  }

  function add_circle(posArray, colArray, center, radius, color, numSegments = 100) {
    for (let i = 0; i < numSegments; i++) {
      const a1 = (2 * Math.PI * i) / numSegments;
      const a2 = (2 * Math.PI * (i + 1)) / numSegments;
      const p1 = vec2(
        center[0] + radius * Math.cos(a1),
        center[1] + radius * Math.sin(a1),
      );
      const p2 = vec2(
        center[0] + radius * Math.cos(a2),
        center[1] + radius * Math.sin(a2),
      );
      posArray.push(center, p1, p2);
      colArray.push(color, color, color);
    }
  }

  const point_size = 20 * (2 / canvas.height);
  var positions = [];
  var point_colors = [];

  function click_handler(ev) {
    const bounding = ev.target.getBoundingClientRect();
    const leftdif = bounding.left / canvas.width;
    const topdif = bounding.top / canvas.height;

    var mousepos = vec2(
      (2 * ev.clientX) / canvas.width - 1 - leftdif,
      (2 * (canvas.height - ev.clientY - 1)) / canvas.height - 1 + topdif,
    );
    const selectedColor = colors[colorsMenu.selectedIndex];
    const c = vec4(
      selectedColor.r,
      selectedColor.g,
      selectedColor.b,
      selectedColor.a,
    );

    if (mode === 0) {

      const numVerts = add_point(positions, mousepos, point_size);
      for (let i = 0; i < numVerts; i++) {
        point_colors.push(c);
      }
    } else if (mode === 1) {

      if (recordedPoints.length < 2) {
        const numVerts = add_point(positions, mousepos, point_size);
        for (let i = 0; i < numVerts; i++) {
          point_colors.push(c);
        }
        recordedPoints.push(mousepos);
      } else {

        positions.splice(-12);
        point_colors.splice(-12);

        positions.push(recordedPoints[0], recordedPoints[1], mousepos);
        point_colors.push(c, c, c);

        recordedPoints = [];
      }
    } else if (mode === 2) {

      if (recordedPoints.length < 1) {
        const numVerts = add_point(positions, mousepos, point_size);
        for (let i = 0; i < numVerts; i++) {
          point_colors.push(c);
        }
        recordedPoints.push(mousepos);
      } else {

        positions.splice(-6);
        point_colors.splice(-6);

        const center = recordedPoints[0];
        const radius = Math.hypot(
          mousepos[0] - center[0],
          mousepos[1] - center[1],
        );
        add_circle(positions, point_colors, center, radius, c);

        recordedPoints = [];
      }
    }
    render();
    console.log(mousepos);
  }

  function clear_handler(ev) {
    positions = [];
    point_colors = [];
    recordedPoints = [];
    colorsIndex = clearMenu.selectedIndex;
    render();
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
    device.queue.writeBuffer(
      positionBuffer,
       0,
      flatten(positions),
    );
    const colorBuffer = device.createBuffer({
      size: flatten(point_colors).byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(
      colorBuffer,
       0,
      flatten(point_colors),
    );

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
