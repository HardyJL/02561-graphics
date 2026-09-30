struct Uniforms {
    pos: vec4f,
    dir: vec4f,
    plane: vec4f,
    screen: vec4f,
};

struct Sprite {
    position: vec2f,
    textureIndex: f32,
    _padding: f32,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var<storage, read> worldMap: array<u32>;
@group(0) @binding(2) var wallTextures: texture_2d_array<f32>;
@group(0) @binding(3) var<storage, read> sprites: array<Sprite>;

const MAP_WIDTH: i32 = 24;
const MAP_HEIGHT: i32 = 24;
const TEX_WIDTH: i32 = 64;
const TEX_HEIGHT: i32 = 64;
const TEXTURE_COUNT: i32 = 11;
const FLOOR_TEXTURE: i32 = 3; // greystone.png
const CEILING_TEXTURE: i32 = 6; // wood.png

struct Hit {
    distance: f32,
    cell: u32,
    side: i32,
    wallX: f32,
    mapPos: vec2i,
};

fn castRay(origin: vec2f, rayDir: vec2f) -> Hit {
    var result = Hit();
    result.distance = 1e30;

    var mapX = i32(floor(origin.x));
    var mapY = i32(floor(origin.y));

    var deltaDistX = 1e30;
    var deltaDistY = 1e30;
    if (rayDir.x != 0.0) {
        deltaDistX = abs(1.0 / rayDir.x);
    }
    if (rayDir.y != 0.0) {
        deltaDistY = abs(1.0 / rayDir.y);
    }

    var stepX: i32;
    var stepY: i32;
    var sideDistX: f32;
    var sideDistY: f32;

    if (rayDir.x < 0.0) {
        stepX = -1;
        sideDistX = (origin.x - f32(mapX)) * deltaDistX;
    } else {
        stepX = 1;
        sideDistX = (f32(mapX) + 1.0 - origin.x) * deltaDistX;
    }

    if (rayDir.y < 0.0) {
        stepY = -1;
        sideDistY = (origin.y - f32(mapY)) * deltaDistY;
    } else {
        stepY = 1;
        sideDistY = (f32(mapY) + 1.0 - origin.y) * deltaDistY;
    }

    var hit = false;
    var side = 0;
    var cell = 0u;
    var iterations = 0;

    while (!hit && iterations < 256) {
        iterations += 1;

        if (sideDistX < sideDistY) {
            sideDistX += deltaDistX;
            mapX += stepX;
            side = 0;
        } else {
            sideDistY += deltaDistY;
            mapY += stepY;
            side = 1;
        }

        if (mapX < 0 || mapX >= MAP_WIDTH || mapY < 0 || mapY >= MAP_HEIGHT) {
            break;
        }

        cell = worldMap[mapX * MAP_HEIGHT + mapY];
        if (cell > 0u) {
            hit = true;
        }
    }

    if (!hit) {
        return result;
    }

    var perpWallDist: f32;
    var wallX: f32;
    if (side == 0) {
        perpWallDist = sideDistX - deltaDistX;
        wallX = origin.y + perpWallDist * rayDir.y;
    } else {
        perpWallDist = sideDistY - deltaDistY;
        wallX = origin.x + perpWallDist * rayDir.x;
    }
    wallX -= floor(wallX);

    result.distance = perpWallDist;
    result.cell = cell;
    result.side = side;
    result.wallX = wallX;
    result.mapPos = vec2i(mapX, mapY);

    return result;
}

// World-space position on the floor/ceiling plane seen through a pixel.
fn floorWorldPos(fragCoord: vec2f) -> vec2f {
    let screenWidth = uniforms.screen.x;
    let screenHeight = uniforms.screen.y;
    let cameraX = 2.0 * fragCoord.x / screenWidth - 1.0;
    let rayDir = uniforms.dir.xy + uniforms.plane.xy * cameraX;
    let p = max(abs(fragCoord.y - screenHeight * 0.5), 0.5);
    let rowDistance = (0.5 * screenHeight) / p;
    return uniforms.pos.xy + rowDistance * rayDir;
}

// Wireframe: outline every wall face (block edges + top/bottom lines).
fn wireframe(fragCoord: vec2f, hit: Hit) -> vec3f {
    let screenWidth = uniforms.screen.x;
    let screenHeight = uniforms.screen.y;
    let lineColor = vec3f(0.0, 1.0, 0.0);

    let lineHeight = screenHeight / max(hit.distance, 1e-4);
    let drawStart = -lineHeight * 0.5 + screenHeight * 0.5;
    let drawEnd = lineHeight * 0.5 + screenHeight * 0.5;

    // floor and ceiling: grid lines along the map cell borders
    if (hit.distance >= 1e29 || fragCoord.y < drawStart - 1.0 || fragCoord.y > drawEnd + 1.0) {
        let p0 = floorWorldPos(fragCoord);
        let px = floorWorldPos(fragCoord + vec2f(1.0, 0.0));
        let py = floorWorldPos(fragCoord + vec2f(0.0, 1.0));
        let footprint = max(abs(px - p0), abs(py - p0));

        let f = fract(p0);
        let distToLine = min(f, 1.0 - f);
        if (distToLine.x < footprint.x || distToLine.y < footprint.y) {
            if (fragCoord.y >= screenHeight * 0.5) {
                return vec3f(0.0, 0.5, 1.0); // floor
            }
            return vec3f(1.0, 0.3, 0.3); // ceiling
        }
        return vec3f(0.0);
    }

    // horizontal edges (top and bottom of the wall)
    if (abs(fragCoord.y - drawStart) < 1.0 || abs(fragCoord.y - drawEnd) < 1.0) {
        return lineColor;
    }

    // vertical edges: neighbouring pixel column hits a different face
    let nextCameraX = 2.0 * (fragCoord.x + 1.0) / screenWidth - 1.0;
    let nextDir = uniforms.dir.xy + uniforms.plane.xy * nextCameraX;
    let next = castRay(uniforms.pos.xy, nextDir);

    let differentFace = any(next.mapPos != hit.mapPos) || next.side != hit.side;
    if (differentFace) {
        let nextHeight = screenHeight / max(next.distance, 1e-4);
        let h = max(lineHeight, select(nextHeight, 0.0, next.distance >= 1e29));
        if (abs(fragCoord.y - screenHeight * 0.5) <= h * 0.5) {
            return lineColor;
        }
    }

    return vec3f(0.0);
}

fn floorTextureCoords(floorPos: vec2f) -> vec2i {
    let texX = i32(fract(floorPos.x) * f32(TEX_WIDTH)) & (TEX_WIDTH - 1);
    let texY = i32(fract(floorPos.y) * f32(TEX_HEIGHT)) & (TEX_HEIGHT - 1);

    return vec2i(texX, texY);
}

fn sampleSprites(fragCoord: vec2f, wallDistance: f32) -> vec4f {
    let screenWidth = uniforms.screen.x;
    let screenHeight = uniforms.screen.y;

    // Inverse of the 2x2 camera matrix [planeX dirX; planeY dirY].
    let invDet =
        1.0 / (uniforms.plane.x * uniforms.dir.y - uniforms.dir.x * uniforms.plane.y);

    // nearest sprite in front of the wall wins
    var bestDistance = wallDistance;
    var result = vec4f(0.0);

    for (var i = 0u; i < arrayLength(&sprites); i++) {
        let sprite = sprites[i];
        let relative = sprite.position - uniforms.pos.xy;

        let transformX = invDet *
            (uniforms.dir.y * relative.x - uniforms.dir.x * relative.y);
        let transformY = invDet *
            (-uniforms.plane.y * relative.x + uniforms.plane.x * relative.y);

        if (transformY <= 0.0 || transformY >= bestDistance) {
            continue;
        }

        let spriteScreenX = (screenWidth * 0.5) * (1.0 + transformX / transformY);
        let spriteSize = abs(screenHeight / transformY);
        let drawStartX = spriteScreenX - spriteSize * 0.5;
        let drawEndX = spriteScreenX + spriteSize * 0.5;
        let drawStartY = screenHeight * 0.5 - spriteSize * 0.5;
        let drawEndY = screenHeight * 0.5 + spriteSize * 0.5;

        if (fragCoord.x < drawStartX || fragCoord.x >= drawEndX ||
            fragCoord.y < drawStartY || fragCoord.y >= drawEndY) {
            continue;
        }

        let texX = clamp(
            i32((fragCoord.x - drawStartX) * f32(TEX_WIDTH) / spriteSize),
            0,
            TEX_WIDTH - 1
        );
        let texY = clamp(
            i32((fragCoord.y - drawStartY) * f32(TEX_HEIGHT) / spriteSize),
            0,
            TEX_HEIGHT - 1
        );
        let textureIndex = clamp(
            i32(sprite.textureIndex),
            0,
            TEXTURE_COUNT - 1
        );
        let texel = textureLoad(
            wallTextures,
            vec2i(texX, texY),
            textureIndex,
            0
        );

        // black = transparent
        if (texel.r <= 0.0 && texel.g <= 0.0 && texel.b <= 0.0) {
            continue;
        }

        bestDistance = transformY;
        result = vec4f(texel.rgb, 1.0);
    }

    return result;
}

@vertex
fn main_vs(@builtin(vertex_index) vertexIndex: u32) -> @builtin(position) vec4f {
    var positions = array<vec2f, 3>(
        vec2f(-1.0, -1.0),
        vec2f(3.0, -1.0),
        vec2f(-1.0, 3.0)
    );

    return vec4f(positions[vertexIndex], 0.0, 1.0);
}

@fragment
fn main_fs(@builtin(position) fragCoord: vec4f) -> @location(0) vec4f {
    let screenWidth = uniforms.screen.x;
    let screenHeight = uniforms.screen.y;

    let cameraX = 2.0 * fragCoord.x / screenWidth - 1.0;
    let rayDir = uniforms.dir.xy + uniforms.plane.xy * cameraX;

    let hit = castRay(uniforms.pos.xy, rayDir);

    if (uniforms.screen.w > 0.5) {
        return vec4f(wireframe(fragCoord.xy, hit), 1.0);
    }

    let lineHeight = screenHeight / max(hit.distance, 1e-4);
    let drawStart = -lineHeight * 0.5 + screenHeight * 0.5;
    let drawEnd = lineHeight * 0.5 + screenHeight * 0.5;

    var color = vec3f(0.0);

    if (fragCoord.y < drawStart || fragCoord.y >= drawEnd) {
        // floor and ceiling
        let p = max(abs(fragCoord.y - screenHeight * 0.5), 0.5);
        let rowDistance = (0.5 * screenHeight) / p;
        let floorPos = uniforms.pos.xy + rowDistance * rayDir;
        let floorTex = floorTextureCoords(floorPos);

        if (fragCoord.y >= screenHeight * 0.5) {
            color = textureLoad(
                wallTextures,
                floorTex,
                FLOOR_TEXTURE,
                0
            ).rgb * 0.5;
        } else {
            color = textureLoad(
                wallTextures,
                floorTex,
                CEILING_TEXTURE,
                0
            ).rgb;
        }
    } else {
        color = vec3f(1.0, 1.0, 0.0);

        if (uniforms.screen.z > 0.5) {
            var texX = i32(hit.wallX * f32(TEX_WIDTH));

            if (hit.side == 0 && rayDir.x > 0.0) {
                texX = TEX_WIDTH - texX - 1;
            }
            if (hit.side == 1 && rayDir.y < 0.0) {
                texX = TEX_WIDTH - texX - 1;
            }
            texX = clamp(texX, 0, TEX_WIDTH - 1);

            let texY = clamp(
                i32(floor(
                    (fragCoord.y - drawStart) * f32(TEX_HEIGHT) / lineHeight
                )),
                0,
                TEX_HEIGHT - 1
            );
            let texNum = clamp(i32(hit.cell) - 1, 0, TEXTURE_COUNT - 1);

            color = textureLoad(
                wallTextures,
                vec2i(texX, texY),
                texNum,
                0
            ).rgb;
        } else if (hit.cell == 1u) {
            color = vec3f(1.0, 0.0, 0.0);
        } else if (hit.cell == 2u) {
            color = vec3f(0.0, 1.0, 0.0);
        } else if (hit.cell == 3u) {
            color = vec3f(0.0, 0.35, 1.0);
        } else if (hit.cell == 4u) {
            color = vec3f(1.0, 1.0, 1.0);
        } else if (hit.cell == 5u) {
            color = vec3f(0.0, 1.0, 1.0);
        } else if (hit.cell == 6u) {
            color = vec3f(1.0, 0.0, 1.0);
        } else if (hit.cell == 7u) {
            color = vec3f(1.0, 0.5, 0.0);
        }

        // darken y-sides
        if (hit.side == 1) {
            color *= 0.5;
        }
    }

    let spritePixel = sampleSprites(fragCoord.xy, hit.distance);
    if (spritePixel.a > 0.0) {
        color = spritePixel.rgb;
    }

    return vec4f(color, 1.0);
}
