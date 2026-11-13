struct Uniforms {
    mvp: mat4x4f,
    model: mat4x4f,
    light_mvp: mat4x4f,
    eye: vec3f,
    visibility: f32,
    light_pos: vec3f,
    L_e: f32,
    L_a: f32,
    k_d: f32,
    k_s: f32,
    s: f32,
}

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

// The shadow map is sampled directly with textureLoad so the shader does not
// depend on float32 texture filtering.
@group(0) @binding(1)
var shadowMap: texture_2d<f32>;

struct VSOutGround {
    @builtin(position)
    position: vec4f,
    @location(0)
    texCoord: vec2f,
}

@vertex
fn main_vs_ground(
    @location(0)inPos: vec4f,
    @location(3) texCoord: vec2f,
    @builtin(instance_index) instance: u32
) -> VSOutGround {
    var vsOut: VSOutGround;

    vsOut.position = uniforms.mvp * inPos;

    vsOut.texCoord = texCoord;

    return vsOut;
}

@fragment
fn main_fs_ground(@location(0)texCoords: vec2f) -> @location(0) vec4f {

    // For inspection, show the depth rendered from the light's point of view.
    // The power increases the contrast because all visible depths are close
    // to the far plane.
    let dims = vec2i(textureDimensions(shadowMap));
    let coord = clamp(vec2i(texCoords * vec2f(dims)), vec2i(0), dims - vec2i(1));
    let depth = textureLoad(shadowMap, coord, 0).r;

    return vec4f(vec3f(pow(depth, 16.0)), 1.0);
}

struct VSOut {
    @builtin(position)
    position: vec4f,
    @location(0)
    inPos: vec4f,
    @location(1)
    color: vec4f,
    @location(2)
    normal: vec4f,
}

@vertex
fn main_vs_teapot(
    @location(0)inPos: vec4f,
    @location(1) color: vec4f,
    @location(2) normal: vec4f,
    @builtin(instance_index) instance: u32
) -> VSOut {
    var vsOut: VSOut;

    vsOut.position = uniforms.mvp * inPos;

    vsOut.inPos = inPos;
    vsOut.color = color;
    vsOut.normal = normal;

    return vsOut;
}

@fragment
fn main_fs_teapot(
    @location(0)inPos: vec4f,
    @location(1) color: vec4f,
    @location(2) normal: vec4f
) -> @location(0) vec4f {

    // Interpolation breaks unit length, so renormalize.
    let n = normalize(normal.xyz);

    let k_d = vec3f(1) * uniforms.k_d;
    let k_a = k_d;
    let k_s = vec3f(1, 1, 1) * uniforms.k_s;

    let l_e = -normalize(uniforms.light_pos - (uniforms.model * inPos).xyz);
    let omega_i = -l_e;

    let L_e = vec3f(1, 1, 1) * uniforms.L_e;
    let L_i = L_e;
    let L_a = vec3f(1, 1, 1) * uniforms.L_a;

    let w_o = normalize(uniforms.eye - inPos.xyz);

    let w_r = 2 * dot(omega_i, n) * n - omega_i;

    let L_P_rs = k_s * L_i * pow(max(dot(w_r, w_o), 0.0), uniforms.s);

    let L_rd = k_d * L_e * max(dot(n, omega_i), 0.0);

    let L_ra = k_a * L_a;

    // Hide specular highlights on back-facing fragments.
    let L_P_rs_select = select(vec3f(0, 0, 0), L_P_rs, dot(n, omega_i) > 0.0);

    let L_o = L_rd + L_ra + L_P_rs_select;

    return vec4f(L_o, 1.0);
}

struct VSOutShadow {
    @builtin(position)
    position: vec4f,
}

@vertex
fn main_vs_shadow(@location(0)inPos: vec4f) -> VSOutShadow {
    var vsOut: VSOutShadow;

    vsOut.position = uniforms.mvp * inPos;

    return vsOut;
}

@fragment
fn main_fs_shadow(@builtin(position)position: vec4f) -> @location(0) vec4f {

    // Store the fragment depth directly in the red channel.
    return vec4f(position.z, 0.0, 0.0, 1.0);
}
