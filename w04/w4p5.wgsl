struct Uniforms {
    eye: vec3f,
    L_e: f32,
    L_a: f32,
    k_d: f32,
    k_s: f32,
    shininess: f32,
    modelViewProjection: mat4x4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

struct VSOut {
    @builtin(position)
    position: vec4f,
    @location(0)
    inputPosition: vec4f,
};

@vertex
fn main_vs(@location(0)inputPosition: vec4f, @builtin(instance_index) instance: u32) -> VSOut {
    var output: VSOut;
    output.position = uniforms.modelViewProjection * inputPosition;
    output.inputPosition = inputPosition;
    return output;
}

@fragment
fn main_fs(@location(0)inputPosition: vec4f) -> @location(0) vec4f {

    let n = normalize(inputPosition.xyz);

    let kd = vec3f(1.0, 0.0, 0.0) * uniforms.k_d;
    let ka = kd;
    let ks = vec3f(1.0, 1.0, 1.0) * uniforms.k_s;

    let omega_i = vec3f(0.0, 0.0, 1.0);

    let Le = vec3f(1.0) * uniforms.L_e;
    let La = vec3f(1.0) * uniforms.L_a;

    let w_o = normalize(uniforms.eye - inputPosition.xyz);

    let w_r = 2.0 * dot(omega_i, n) * n - omega_i;

    let normalDotLight = max(dot(n, omega_i), 0.0);
    let L_rd = kd * Le * normalDotLight;
    let L_ra = ka * La;

    let L_rs = ks * Le * pow(max(dot(w_r, w_o), 0.0), uniforms.shininess);
    let L_rs_front = select(vec3f(0.0), L_rs, dot(n, omega_i) > 0.0);

    let L_o = L_rd + L_ra + L_rs_front;
    return vec4f(L_o, 1.0);
}
