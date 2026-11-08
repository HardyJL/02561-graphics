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
    { r: 0.0, g: 0.0, b: 0.0, a: 1.0 }, // 0: Black
    { r: 1.0, g: 0.0, b: 0.0, a: 1.0 }, // 1: Red
    { r: 1.0, g: 1.0, b: 0.0, a: 1.0 }, // 2: Yellow
    { r: 0.0, g: 1.0, b: 0.0, a: 1.0 }, // 3: Green
    { r: 0.0, g: 0.0, b: 1.0, a: 1.0 }, // 4: Blue
    { r: 1.0, g: 0.0, b: 1.0, a: 1.0 }, // 5: Magenta
    { r: 0.0, g: 1.0, b: 1.0, a: 1.0 }, // 6: Cyan
    { r: 0.3921, g: 0.5843, b: 0.9294, a: 1.0 }, // 7: Cornflower
  ];

  var colorsIndex = 7;

  var mode = 0; // 0: Points mode, 1: Triangles mode, 2: Circle mode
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

  // A point is 1 pixel in Webgpu using tringles to draw larger points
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

  // Creating a buffer and conneting it to location 0 in the vertex shader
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
      // Points mode
      const numVerts = add_point(positions, mousepos, point_size);
      for (let i = 0; i < numVerts; i++) {
        point_colors.push(c);
      }
    } else if (mode === 1) {
      // Triangles mode
      if (recordedPoints.length < 2) {
        const numVerts = add_point(positions, mousepos, point_size);
        for (let i = 0; i < numVerts; i++) {
          point_colors.push(c);
        }
        recordedPoints.push(mousepos);
      } else {
        // Third point clicked: remove the 2 temporary points (12 vertices, 4 triangles)
        positions.splice(-12);
        point_colors.splice(-12);

        // Add 1 triangle (3 vertices)
        positions.push(recordedPoints[0], recordedPoints[1], mousepos);
        point_colors.push(c, c, c);

        // Clear record
        recordedPoints = [];
      }
    } else if (mode === 2) {
      // Circle mode
      if (recordedPoints.length < 1) {
        const numVerts = add_point(positions, mousepos, point_size);
        for (let i = 0; i < numVerts; i++) {
          point_colors.push(c);
        }
        recordedPoints.push(mousepos);
      } else {
        // Second point clicked: remove temporary center point (6 vertices, 2 triangles)
        positions.splice(-6);
        point_colors.splice(-6);

        const center = recordedPoints[0];
        const radius = Math.hypot(
          mousepos[0] - center[0],
          mousepos[1] - center[1],
        );
        add_circle(positions, point_colors, center, radius, c);

        // Clear record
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

  const colorBufferLayout = {
    arrayStride: sizeof["vec4"],
    attributes: [
      {
        format: "float32x4",
        offset: 0,
        shaderLocation: 1, // Color, see vertex shader
      },
    ],
  };

  // Rendering Pipeline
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
      /*bufferOffset=*/ 0,
      flatten(positions),
    );
    const colorBuffer = device.createBuffer({
      size: flatten(point_colors).byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(
      colorBuffer,
      /*bufferOffset=*/ 0,
      flatten(point_colors),
    );
    // Create a render pass in a command buffer and submit it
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

    // Render pass commands to set the pipeline and the vertex buffer and to draw the contents of the vertex buffer
    pass.setPipeline(pipeline);
    pass.setVertexBuffer(0, positionBuffer);
    pass.setVertexBuffer(1, colorBuffer);
    pass.draw(positions.length);
    pass.end();
    device.queue.submit([encoder.finish()]);
  }
  render();
}
