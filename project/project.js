"use strict";

const MAP_WIDTH = 24;
const MAP_HEIGHT = 24;
const TEXTURE_WIDTH = 64;
const TEXTURE_HEIGHT = 64;

const WALL_TEXTURE_FILES = [
    "eagle.png",
    "redbrick.png",
    "purplestone.png",
    "greystone.png",
    "bluestone.png",
    "mossy.png",
    "wood.png",
    "colorstone.png",
];

const SPRITE_TEXTURE_FILES = [
    "barrel.png",
    "pillar.png",
    "greenlight.png",
];

const TEXTURE_FILES = [...WALL_TEXTURE_FILES, ...SPRITE_TEXTURE_FILES];
const TEXTURE_COUNT = TEXTURE_FILES.length;

const BARREL_TEXTURE = WALL_TEXTURE_FILES.length;
const PILLAR_TEXTURE = WALL_TEXTURE_FILES.length + 1;
const GREENLIGHT_TEXTURE = WALL_TEXTURE_FILES.length + 2;

// indexed as worldMap[x][y]
const worldMap = [
    [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 7, 7, 7, 7, 7, 7, 7, 7],
    [4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 7],
    [4, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7],
    [4, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7],
    [4, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 7],
    [4, 0, 4, 0, 0, 0, 0, 5, 5, 5, 5, 5, 5, 5, 5, 5, 7, 7, 0, 7, 7, 7, 7, 7],
    [4, 0, 5, 0, 0, 0, 0, 5, 0, 5, 0, 5, 0, 5, 0, 5, 7, 0, 0, 0, 7, 7, 7, 1],
    [4, 0, 6, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 5, 7, 0, 0, 0, 0, 0, 0, 8],
    [4, 0, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 7, 7, 1],
    [4, 0, 8, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 5, 7, 0, 0, 0, 0, 0, 0, 8],
    [4, 0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 5, 7, 0, 0, 0, 7, 7, 7, 1],
    [4, 0, 0, 0, 0, 0, 0, 5, 5, 5, 5, 0, 5, 5, 5, 5, 7, 7, 7, 7, 7, 7, 7, 1],
    [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 0, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4],
    [6, 6, 6, 6, 6, 6, 0, 6, 6, 6, 6, 0, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6],
    [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 6, 0, 6, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3],
    [4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 6, 0, 6, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2],
    [4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 6, 2, 0, 0, 5, 0, 0, 2, 0, 0, 0, 2],
    [4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 6, 0, 6, 2, 0, 0, 0, 0, 0, 2, 2, 0, 2, 2],
    [4, 0, 6, 0, 6, 0, 0, 0, 0, 4, 6, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 2],
    [4, 0, 0, 5, 0, 0, 0, 0, 0, 4, 6, 0, 6, 2, 0, 0, 0, 0, 0, 2, 2, 0, 2, 2],
    [4, 0, 6, 0, 6, 0, 0, 0, 0, 4, 6, 0, 6, 2, 0, 0, 5, 0, 0, 2, 0, 0, 0, 2],
    [4, 0, 0, 0, 0, 0, 0, 0, 0, 4, 6, 0, 6, 2, 0, 0, 0, 0, 0, 2, 0, 0, 0, 2],
    [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3],
];

const sprites = [
    // green lights
    { x: 8.5, y: 4.5, texture: GREENLIGHT_TEXTURE },
    { x: 10.5, y: 2.5, texture: GREENLIGHT_TEXTURE },
    { x: 10.5, y: 10.5, texture: GREENLIGHT_TEXTURE },
    { x: 3.5, y: 6.5, texture: GREENLIGHT_TEXTURE },
    { x: 3.5, y: 10.5, texture: GREENLIGHT_TEXTURE },
    { x: 7.5, y: 8.5, texture: GREENLIGHT_TEXTURE },
    { x: 17.5, y: 14.5, texture: GREENLIGHT_TEXTURE },
    { x: 20.5, y: 15.5, texture: GREENLIGHT_TEXTURE },

    // pillars
    { x: 10.5, y: 3.5, texture: PILLAR_TEXTURE },
    { x: 10.5, y: 4.5, texture: PILLAR_TEXTURE },
    { x: 10.5, y: 5.5, texture: PILLAR_TEXTURE },

    // barrels
    { x: 6.5, y: 1.5, texture: BARREL_TEXTURE },
    { x: 7.5, y: 1.5, texture: BARREL_TEXTURE },
    { x: 6.5, y: 3.5, texture: BARREL_TEXTURE },
    { x: 7.5, y: 6.5, texture: BARREL_TEXTURE },
    { x: 3.5, y: 4.5, texture: BARREL_TEXTURE },
    { x: 17.5, y: 15.5, texture: BARREL_TEXTURE },
    { x: 18.5, y: 21.5, texture: BARREL_TEXTURE },
    { x: 21.5, y: 1.5, texture: BARREL_TEXTURE },
];

function getOptions() {
    return {
        textured: document.getElementById("textured-walls").checked,
    };
}

async function loadImageBitmap(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to load texture: ${url}`);
    }

    const blob = await response.blob();
    return createImageBitmap(blob, { colorSpaceConversion: "none" });
}

window.onload = main;

async function main() {
    const gpu = navigator.gpu;
    const adapter = await gpu.requestAdapter();
    const device = await adapter.requestDevice();
    const canvas = document.getElementById("my-canvas");
    const context = canvas.getContext("webgpu");
    // Rendering context for 2D graphics on the HUD canvas
    const hud = document.getElementById("hud");
    const ctx = hud.getContext("2d");
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();

    context.configure({
        device,
        format: canvasFormat,
        alphaMode: "opaque",
    });

    const mapData = new Uint32Array(MAP_WIDTH * MAP_HEIGHT);
    for (let mapX = 0; mapX < MAP_WIDTH; ++mapX) {
        for (let mapY = 0; mapY < MAP_HEIGHT; ++mapY) {
            mapData[mapX * MAP_HEIGHT + mapY] = worldMap[mapX][mapY];
        }
    }

    const mapBuffer = device.createBuffer({
        size: mapData.byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(mapBuffer, 0, mapData);

    // x, y, texture, padding
    const spriteData = new Float32Array(sprites.length * 4);
    for (let i = 0; i < sprites.length; ++i) {
        spriteData[i * 4 + 0] = sprites[i].x;
        spriteData[i * 4 + 1] = sprites[i].y;
        spriteData[i * 4 + 2] = sprites[i].texture;
    }

    const spriteBuffer = device.createBuffer({
        size: spriteData.byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(spriteBuffer, 0, spriteData);

    const uniformBuffer = device.createBuffer({
        size: sizeof["vec4"] * 4,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const textureImages = await Promise.all(
        TEXTURE_FILES.map((file) =>
            loadImageBitmap(new URL(`assets/${file}`, document.baseURI).href),
        ),
    );

    const wallTexture = device.createTexture({
        size: [TEXTURE_WIDTH, TEXTURE_HEIGHT, TEXTURE_COUNT],
        format: "rgba8unorm",
        usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
    });

    for (let layer = 0; layer < textureImages.length; ++layer) {
        device.queue.copyExternalImageToTexture(
            { source: textureImages[layer], flipY: false },
            { texture: wallTexture, origin: [0, 0, layer] },
            {
                width: textureImages[layer].width,
                height: textureImages[layer].height,
            },
        );
    }

    const wallTextureView = wallTexture.createView({
        dimension: "2d-array",
        arrayLayerCount: TEXTURE_COUNT,
    });

    const wgslFile = document.getElementById("wgsl").src;
    const wgslCode = await fetch(wgslFile, { cache: "reload" }).then((response) =>
        response.text(),
    );
    const wgsl = device.createShaderModule({ code: wgslCode });

    const pipeline = device.createRenderPipeline({
        layout: "auto",
        vertex: {
            module: wgsl,
            entryPoint: "main_vs",
        },
        fragment: {
            module: wgsl,
            entryPoint: "main_fs",
            targets: [{ format: canvasFormat }],
        },
        primitive: {
            topology: "triangle-list",
            cullMode: "none",
        },
    });

    const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: uniformBuffer } },
            { binding: 1, resource: { buffer: mapBuffer } },
            { binding: 2, resource: wallTextureView },
            { binding: 3, resource: { buffer: spriteBuffer } },
        ],
    });

    let posX, posY, dirX, dirY, planeX, planeY;

    const keys = new Set();
    let dragging = false;
    let lastPointerX = 0;

    function isWall(x, y) {
        const mapX = Math.floor(x);
        const mapY = Math.floor(y);

        if (mapX < 0 || mapX >= MAP_WIDTH || mapY < 0 || mapY >= MAP_HEIGHT) {
            return true;
        }

        return worldMap[mapX][mapY] > 0;
    }

    function movePlayer(dx, dy) {
        if (!isWall(posX + dx, posY)) {
            posX += dx;
        }
        if (!isWall(posX, posY + dy)) {
            posY += dy;
        }
    }

    function rotatePlayer(angle) {
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);

        const oldDirX = dirX;
        dirX = dirX * cos - dirY * sin;
        dirY = oldDirX * sin + dirY * cos;

        const oldPlaneX = planeX;
        planeX = planeX * cos - planeY * sin;
        planeY = oldPlaneX * sin + planeY * cos;
    }

    function resetView() {
        posX = 4.5;
        posY = 4.5;
        dirX = 1.0;
        dirY = 0.0;
        planeX = 0.0;
        planeY = -0.66;
        keys.clear();
    }

    function normalizeKey(event) {
        if (event.code.startsWith("Key")) {
            return event.code.slice(3).toLowerCase();
        }

        return event.key.toLowerCase();
    }

    window.addEventListener("keydown", (event) => {
        const key = normalizeKey(event);
        if (key.startsWith("arrow") || key === " ") {
            event.preventDefault();
        }
        keys.add(key);
    });

    window.addEventListener("keyup", (event) => {
        keys.delete(normalizeKey(event));
    });

    window.addEventListener("blur", () => {
        keys.clear();
    });

    // The HUD canvas lies on top of the WebGPU canvas, so it receives the
    // mouse events (like hud.onmousedown in the HUD example).
    hud.addEventListener("pointerdown", (event) => {
        dragging = true;
        lastPointerX = event.clientX;
        hud.setPointerCapture(event.pointerId);
        canvas.focus();
    });

    hud.addEventListener("pointermove", (event) => {
        if (!dragging) {
            return;
        }

        const dx = event.clientX - lastPointerX;
        lastPointerX = event.clientX;
        rotatePlayer(-dx * 0.003);
    });

    function stopDragging(event) {
        dragging = false;
        if (hud.hasPointerCapture(event.pointerId)) {
            hud.releasePointerCapture(event.pointerId);
        }
    }

    hud.addEventListener("pointerup", stopDragging);
    hud.addEventListener("pointercancel", stopDragging);

    function updatePlayer(dt) {
        const moveSpeed = dt * 5.0;
        const rotSpeed = dt * 3.0;

        if (keys.has("w") || keys.has("arrowup")) {
            movePlayer(dirX * moveSpeed, dirY * moveSpeed);
        }
        if (keys.has("s") || keys.has("arrowdown")) {
            movePlayer(-dirX * moveSpeed, -dirY * moveSpeed);
        }
        if (keys.has("a") || keys.has("arrowleft")) {
            rotatePlayer(rotSpeed);
        }
        if (keys.has("d") || keys.has("arrowright")) {
            rotatePlayer(-rotSpeed);
        }

        const planeLength = Math.hypot(planeX, planeY);
        if (planeLength > 1e-6) {
            const rightX = planeX / planeLength;
            const rightY = planeY / planeLength;

            if (keys.has("q")) {
                movePlayer(-rightX * moveSpeed, -rightY * moveSpeed);
            }
            if (keys.has("e")) {
                movePlayer(rightX * moveSpeed, rightY * moveSpeed);
            }
        }
    }

    const fpsElement = document.getElementById("fps");
    let wireframeMode = false;

    function render() {
        const options = getOptions();
        const uniformData = flatten([
            vec4(posX, posY, 0.0, 0.0),
            vec4(dirX, dirY, 0.0, 0.0),
            vec4(planeX, planeY, 0.0, 0.0),
            vec4(
                canvas.width,
                canvas.height,
                options.textured ? 1.0 : 0.0,
                wireframeMode ? 1.0 : 0.0,
            ),
        ]);
        device.queue.writeBuffer(uniformBuffer, 0, uniformData);

        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({
            colorAttachments: [
                {
                    view: context.getCurrentTexture().createView(),
                    loadOp: "clear",
                    storeOp: "store",
                    clearValue: { r: 0.0, g: 0.0, b: 0.0, a: 1.0 },
                },
            ],
        });

        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.draw(3);
        pass.end();

        device.queue.submit([encoder.finish()]);
    }

    let lastTime = performance.now();
    let fpsAccumulator = 0.0;
    let fpsFrames = 0;

    // HUD: minimap drawn with the 2D canvas API on top of the 3D view.
    const MINIMAP_CELL = 10;
    const MINIMAP_MARGIN = 16;
    const MINIMAP_SIZE = MAP_WIDTH * MINIMAP_CELL;
    const minimapToggle = document.getElementById("show-minimap");

    function draw2D() {
        ctx.clearRect(0, 0, hud.width, hud.height); // Clear <hud>
        if (!minimapToggle.checked) {
            return;
        }

        const ox = hud.width - MINIMAP_SIZE - MINIMAP_MARGIN;
        const oy = MINIMAP_MARGIN;
        // map x -> screen down, map y -> screen right (worldMap as written).
        const toScreen = (mx, my) => [
            ox + my * MINIMAP_CELL,
            oy + mx * MINIMAP_CELL,
        ];

        // background
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
        ctx.fillRect(ox - 4, oy - 4, MINIMAP_SIZE + 8, MINIMAP_SIZE + 8);

        // walls, using the wall textures from the assets folder
        ctx.imageSmoothingEnabled = false;
        for (let mx = 0; mx < MAP_WIDTH; ++mx) {
            for (let my = 0; my < MAP_HEIGHT; ++my) {
                const cell = worldMap[mx][my];
                if (cell === 0) {
                    continue;
                }
                const [sx, sy] = toScreen(mx, my);
                ctx.drawImage(
                    textureImages[cell - 1],
                    sx,
                    sy,
                    MINIMAP_CELL,
                    MINIMAP_CELL,
                );
            }
        }

        // sprites, using their textures
        const spriteSize = MINIMAP_CELL * 0.8;
        for (const sprite of sprites) {
            const [sx, sy] = toScreen(sprite.x, sprite.y);
            ctx.drawImage(
                textureImages[sprite.texture],
                sx - spriteSize / 2,
                sy - spriteSize / 2,
                spriteSize,
                spriteSize,
            );
        }

        // field of view (camera plane edges)
        const [px, py] = toScreen(posX, posY);
        const viewDist = 3.0;
        const [lx, ly] = toScreen(
            posX + (dirX - planeX) * viewDist,
            posY + (dirY - planeY) * viewDist,
        );
        const [rx, ry] = toScreen(
            posX + (dirX + planeX) * viewDist,
            posY + (dirY + planeY) * viewDist,
        );
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.closePath();
        ctx.fillStyle = "rgba(255, 255, 0, 0.25)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 0, 0.9)";
        ctx.stroke();

        // player
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, 2 * Math.PI);
        ctx.fillStyle = "rgba(255, 60, 60, 1)";
        ctx.fill();

        // text
        ctx.font = '16px "Times New Roman"';
        ctx.fillStyle = "rgba(255, 255, 255, 1)";
        const angle = (Math.atan2(dirY, dirX) * 180) / Math.PI;
        ctx.fillText(
            `Pos: ${posX.toFixed(1)}, ${posY.toFixed(1)}`,
            ox,
            oy + MINIMAP_SIZE + 20,
        );
        ctx.fillText(
            `Angle: ${Math.floor((angle + 360) % 360)}°`,
            ox,
            oy + MINIMAP_SIZE + 40,
        );
    }

    function frame(now) {
        requestAnimationFrame(frame);

        let dt = (now - lastTime) / 1000.0;
        lastTime = now;
        dt = Math.min(dt, 0.05);

        updatePlayer(dt);
        draw2D();
        render();

        if (dt > 0.0) {
            fpsAccumulator += dt;
            fpsFrames += 1;

            if (fpsAccumulator >= 0.5) {
                fpsElement.textContent = Math.round(fpsFrames / fpsAccumulator);
                fpsAccumulator = 0.0;
                fpsFrames = 0;
            }
        }
    }

    document.getElementById("reset-view").onclick = resetView;

    const wireframeButton = document.getElementById("toggle-wireframe");
    wireframeButton.onclick = () => {
        wireframeMode = !wireframeMode;
        wireframeButton.textContent = wireframeMode
            ? "Wireframe: On"
            : "Wireframe: Off";
    };
    resetView();
    requestAnimationFrame(frame);
}
