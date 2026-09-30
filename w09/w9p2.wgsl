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
var shadowMap: texture_2d<f32>;

struct VSOutGround {
    @builtin(position)
    position: vec4f,
    @location(0)
    textureCoordinates: vec2f,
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

    return vertexShaderOutput;
}

@fragment
fn main_fs_ground(@location(0)textureCoordinates: vec2f) -> @location(0) vec4f {

    let dimensions = vec2i(textureDimensions(shadowMap));
    let coordinate = clamp(vec2i(textureCoordinates * vec2f(dimensions)), vec2i(0), dimensions - vec2i(1));
    let depth = textureLoad(shadowMap, coordinate, 0).r;

    return vec4f(vec3f(pow(depth, 16.0)), 1.0);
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

    return vertexShaderOutput;
}

@fragment
fn main_fs_teapot(
    @location(0)inputPosition: vec4f,
    @location(1) color: vec4f,
    @location(2) normal: vec4f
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

    let L_P_rs = k_s * L_i * pow(max(dot(w_r, w_o), 0.0), uniforms.shininess);

    let L_rd = k_d * L_e * max(dot(n, omega_i), 0.0);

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
