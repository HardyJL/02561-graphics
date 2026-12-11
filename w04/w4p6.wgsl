struct Uniforms {
    eye: vec3f,
    L_e: f32,
    L_a: f32,
    k_d: f32,
    k_s: f32,
    shininess: f32,
    modelViewProjection: mat4x4f,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct VSOut {
    @builtin(position)
    clipPosition: vec4f,
  @location(0)
    position: vec3f,
  @location(1)
    normal: vec3f,
};

@vertex
fn main_vs(@location(0)inputPosition: vec3f) -> VSOut {
    var output: VSOut;

    output.clipPosition = uniforms.modelViewProjection * vec4f(inputPosition, 1.0);

    output.position = inputPosition;
    output.normal = inputPosition;

    return output;
}

@fragment
fn main_fs(input: VSOut) -> @location(0) vec4f {

    let n = normalize(input.normal);

    let omega_i = vec3f(0.0, 0.0, 1.0);

    let kd = vec3f(1.0, 0.0, 0.0) * uniforms.k_d;
    let ka = kd;
    let ks = vec3f(1.0) * uniforms.k_s;

    let Le = vec3f(1.0) * uniforms.L_e;
    let La = vec3f(1.0) * uniforms.L_a;

    let wo = normalize(uniforms.eye - input.position);

    let wr = normalize(2.0 * dot(omega_i, n) * n - omega_i);

    let normalDotLight = max(dot(n, omega_i), 0.0);
    let Ld = kd * Le * normalDotLight;

    let ambientTerm = ka * La;

    let Ls = ks * Le * pow(max(dot(wr, wo), 0.0), uniforms.shininess);
    let specularSelected = select(vec3f(0.0), Ls, normalDotLight > 0.0);

    let Lo = Ld + ambientTerm + specularSelected;
    return vec4f(Lo, 1.0);
}
