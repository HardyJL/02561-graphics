struct Uniforms {
    modelViewProjection: mat4x4f,
    model: mat4x4f,
    lightModelViewProjection: mat4x4f,
    eye: vec3f,
    visibility: f32,
    lightPosition: vec3f,
    L_e: f32,
    L_a: f32,
    k_d: f32,
    k_s: f32,
    shininess: f32,
}

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

@group(0) @binding(1)
var ourSampler: sampler;

@group(0) @binding(2)
var ourTexture: texture_2d<f32>;

@group(0) @binding(3)
var shadowMap: texture_2d<f32>;

fn shadowVisibility(worldPosition: vec4f) -> f32 {

    let lightClipPosition = uniforms.lightModelViewProjection * worldPosition;

    if lightClipPosition.w <= 0.0 {
        return 1.0;
    }

    let lightNormalizedDeviceCoordinates = lightClipPosition.xyz / lightClipPosition.w;
    let textureCoordinates = vec2f(
        lightNormalizedDeviceCoordinates.x * 0.5 + 0.5,
        0.5 - lightNormalizedDeviceCoordinates.y * 0.5
    );

    if textureCoordinates.x < 0.0 || textureCoordinates.x > 1.0 || textureCoordinates.y < 0.0 || textureCoordinates.y > 1.0
        || lightNormalizedDeviceCoordinates.z < 0.0 || lightNormalizedDeviceCoordinates.z > 1.0 {
        return 1.0;
    }

    let dimensions = vec2i(textureDimensions(shadowMap));
    let coordinate = clamp(vec2i(textureCoordinates * vec2f(dimensions)), vec2i(0), dimensions - vec2i(1));
    let maximumCoordinate = dimensions - vec2i(1);

    let bias = 0.001;

    let radius: i32 = 1;
    var litSamples = 0.0;
    var sampleCount = 0.0;

    for (var y: i32 = -radius; y <= radius; y = y + 1) {
        for (var x: i32 = -radius; x <= radius; x = x + 1) {
            let sampleCoordinate = clamp(coordinate + vec2i(x, y), vec2i(0), maximumCoordinate);
            let depth = textureLoad(shadowMap, sampleCoordinate, 0).r;

            litSamples += select(1.0, 0.0, lightNormalizedDeviceCoordinates.z > depth + bias);
            sampleCount += 1.0;
        }
    }

    return litSamples / sampleCount;
}

struct VSOutGround {
    @builtin(position)
    position: vec4f,
    @location(0)
    textureCoordinates: vec2f,
    @location(1)
    worldPosition: vec4f,
}

@vertex
fn main_vs_ground(
    @location(0)inputPosition: vec4f,
    @location(3) textureCoordinates: vec2f,
    @builtin(instance_index) instance: u32
) -> VSOutGround {
    var vertexShaderOutput: VSOutGround;

    vertexShaderOutput.position = uniforms.modelViewProjection * inputPosition;
    vertexShaderOutput.textureCoordinates = textureCoordinates;
    vertexShaderOutput.worldPosition = uniforms.model * inputPosition;

    return vertexShaderOutput;
}

@fragment
fn main_fs_ground(
    @location(0)textureCoordinates: vec2f,
    @location(1) worldPosition: vec4f
) -> @location(0) vec4f {

    let textureColor = textureSample(ourTexture, ourSampler, textureCoordinates);
    let lit = shadowVisibility(worldPosition);

    let shade = uniforms.L_a + (1.0 - uniforms.L_a) * lit;

    return textureColor * vec4f(vec3f(uniforms.visibility * shade), 1.0);
}

struct VSOut {
    @builtin(position)
    position: vec4f,
    @location(0)
    inputPosition: vec4f,
    @location(1)
    color: vec4f,
    @location(2)
    normal: vec4f,
    @location(3)
    worldPosition: vec4f,
}

@vertex
fn main_vs_teapot(
    @location(0)inputPosition: vec4f,
    @location(1) color: vec4f,
    @location(2) normal: vec4f,
    @builtin(instance_index) instance: u32
) -> VSOut {
    var vertexShaderOutput: VSOut;

    vertexShaderOutput.position = uniforms.modelViewProjection * inputPosition;

    vertexShaderOutput.inputPosition = inputPosition;
    vertexShaderOutput.color = color;
    vertexShaderOutput.normal = normal;
    vertexShaderOutput.worldPosition = uniforms.model * inputPosition;

    return vertexShaderOutput;
}

@fragment
fn main_fs_teapot(
    @location(0)inputPosition: vec4f,
    @location(1) color: vec4f,
    @location(2) normal: vec4f,
    @location(3) worldPosition: vec4f
) -> @location(0) vec4f {

    let n = normalize(normal.xyz);

    let k_d = vec3f(1) * uniforms.k_d;
    let k_a = k_d;
    let k_s = vec3f(1, 1, 1) * uniforms.k_s;

    let l_e = -normalize(uniforms.lightPosition - (uniforms.model * inputPosition).xyz);
    let omega_i = -l_e;

    let L_e = vec3f(1, 1, 1) * uniforms.L_e;
    let L_i = L_e;
    let L_a = vec3f(1, 1, 1) * uniforms.L_a;

    let w_o = normalize(uniforms.eye - inputPosition.xyz);

    let w_r = 2 * dot(omega_i, n) * n - omega_i;

    let lit = shadowVisibility(worldPosition);

    let L_P_rs = k_s * L_i * pow(max(dot(w_r, w_o), 0.0), uniforms.shininess) * lit;

    let L_rd = k_d * L_e * max(dot(n, omega_i), 0.0) * lit;

    let L_ra = k_a * L_a;

    let L_P_rs_select = select(vec3f(0, 0, 0), L_P_rs, dot(n, omega_i) > 0.0);

    let L_o = L_rd + L_ra + L_P_rs_select;

    return vec4f(L_o, 1.0);
}

struct VSOutShadow {
    @builtin(position)
    position: vec4f,
}

@vertex
fn main_vs_shadow(@location(0)inputPosition: vec4f) -> VSOutShadow {
    var vertexShaderOutput: VSOutShadow;

    vertexShaderOutput.position = uniforms.modelViewProjection * inputPosition;

    return vertexShaderOutput;
}

@fragment
fn main_fs_shadow(@builtin(position)position: vec4f) -> @location(0) vec4f {

    return vec4f(position.z, 0.0, 0.0, 1.0);
}
