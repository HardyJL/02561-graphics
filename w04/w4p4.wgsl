struct Uniforms {
    modelViewProjection: mat4x4f,
    eye: vec4f,
    parameters: vec4f,
    shininess: vec4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

struct VSOut {
    @builtin(position)
    position: vec4f,
  @location(0)
    color: vec4f,
};

@vertex
fn main_vs(@location(0)inputPosition: vec3f) -> VSOut {
    var output: VSOut;

    output.position = uniforms.modelViewProjection * vec4f(inputPosition, 1.0);

    let n = normalize(inputPosition);

    let omega_i = vec3f(0.0, 0.0, 1.0);

    let w_o = normalize(uniforms.eye.xyz - inputPosition);

    let Le = vec3f(1.0) * uniforms.parameters.x;
    let La = vec3f(1.0) * uniforms.parameters.y;
    let kd = uniforms.parameters.z;
    let ks = uniforms.parameters.w;
    let shininess = max(uniforms.shininess.x, 1.0);

    let diffuseTint = vec3f(0.85, 0.25, 0.20);
    let specularTint = vec3f(1.0, 1.0, 1.0);

    let k_d = diffuseTint * kd;
    let k_a = k_d;
    let k_s = specularTint * ks;

    let L_ra = k_a * La;

    let normalDotLight = max(dot(n, omega_i), 0.0);
    let L_rd = k_d * Le * normalDotLight;

    var L_rs = vec3f(0.0);
    if normalDotLight > 0.0 {
        let w_r = reflect(-omega_i, n);
        let specular = pow(max(dot(w_r, w_o), 0.0), shininess);
        L_rs = k_s * Le * specular;
    }

    output.color = vec4f(L_ra + L_rd + L_rs, 1.0);
    return output;
}

@fragment
fn main_fs(@location(0)color: vec4f) -> @location(0) vec4f {
    return color;
}
