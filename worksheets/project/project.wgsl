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

// The article reuses the wall texture array for the floor and ceiling.
const FLOOR_TEXTURE: i32 = 3; // greystone.png
const CEILING_TEXTURE: i32 = 6; // wood.png

struct Hit {
    distance: f32,
    cell: u32,
    side: i32,
    wallX: f32,
};

fn castRay(origin: vec2f, rayDir: vec2f) -> Hit {
    var result = Hit();
    result.distance = 1e30;
    result.cell = 0u;
    result.side = 0;
    result.wallX = 0.0;

    var mapX = i32(floor(origin.x));
    var mapY = i32(floor(origin.y));

    // deltaDist is scaled by |rayDir| so sideDist also yields the perpendicular
    // distance that avoids the fisheye distortion described in the article.
    var deltaDistX = 1e30;
    var deltaDistY = 1e30;
    if (rayDir.x != 0.0) {
        deltaDistX = abs(1.0 / rayDir.x);
    }
    if (rayDir.y != 0.0) {
        deltaDistY = abs(1.0 / rayDir.y);
    }

    var stepX = 1;
    var stepY = 1;
    var sideDistX = 0.0;
    var sideDistY = 0.0;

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

    // Jumping exactly one grid cell at a time keeps the DDA exact; sampling at a
    // fixed step size could skip over a thin wall.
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

    var perpWallDist = 0.0;
    if (side == 0) {
        perpWallDist = sideDistX - deltaDistX;
    } else {
        perpWallDist = sideDistY - deltaDistY;
    }

    var wallX = 0.0;
    if (side == 0) {
        wallX = origin.y + perpWallDist * rayDir.y;
    } else {
        wallX = origin.x + perpWallDist * rayDir.x;
    }
    wallX -= floor(wallX);

    result.distance = perpWallDist;
    result.cell = cell;
    result.side = side;
    result.wallX = wallX;

    return result;
}

fn floorTextureCoords(floorPos: vec2f) -> vec2i {
    // The fractional part of the world position selects the texel; the mask
    // keeps the result inside the texture if the coordinates become negative.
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

    // Start at the wall distance so sprites behind the wall are skipped. The
    // nearest opaque sprite wins, which is equivalent to the article's
    // far-to-near sorted drawing order.
    var bestDistance = wallDistance;
    var result = vec4f(0.0);

    for (var i = 0u; i < arrayLength(&sprites); i++) {
        let sprite = sprites[i];
        let relative = sprite.position - uniforms.pos.xy;

        // Transform the sprite position into camera space.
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

        // Black is the transparent color in the sprite textures.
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
    let lineHeight = screenHeight / max(hit.distance, 1e-4);

    // The unclipped draw origin keeps texture coordinates stable when a nearby
    // wall is taller than the screen and would otherwise be clamped.
    let drawStart = -lineHeight * 0.5 + screenHeight * 0.5;
    let drawEnd = lineHeight * 0.5 + screenHeight * 0.5;

    var color = vec3f(0.0);

    if (fragCoord.y < drawStart || fragCoord.y >= drawEnd) {
        // FLOOR AND CEILING CASTING
        // The ceiling is the mirror image of the floor, so the distance is
        // based on the absolute offset from the horizon. The vertical camera
        // position is exactly halfway between floor and ceiling.
        let p = max(abs(fragCoord.y - screenHeight * 0.5), 0.5);
        let rowDistance = (0.5 * screenHeight) / p;
        let floorPos = uniforms.pos.xy + rowDistance * rayDir;
        let floorTex = floorTextureCoords(floorPos);

        // The floor is made darker to suggest depth, like the article does.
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

        // The article darkens y-sides to suggest depth without a real lighting pass.
        if (hit.side == 1) {
            color *= 0.5;
        }
    }

    // Sprites are drawn after the floor and walls, and only where they are in
    // front of the wall distance stored for this screen column.
    let spritePixel = sampleSprites(fragCoord.xy, hit.distance);
    if (spritePixel.a > 0.0) {
        color = spritePixel.rgb;
    }

    return vec4f(color, 1.0);
}
