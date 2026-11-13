struct Uniforms {
    mvp: mat4x4f,
    eye: vec4f,
    params: vec4f,
    shin: vec4f,
};

@group(0) @binding(0)
var<uniform> u: Uniforms;

struct VSOut {
    @builtin(position)
    pos: vec4f,
  @location(0)
    col: vec4f,
};

@vertex
fn main_vs(@location(0)p: vec3f) -> VSOut {
    var o: VSOut;

    o.pos = u.mvp * vec4f(p, 1.0);

    let n = normalize(p);

    let omega_i = vec3f(0.0, 0.0, 1.0);

    let w_o = normalize(u.eye.xyz - p);

    let Le = vec3f(1.0) * u.params.x;
    let La = vec3f(1.0) * u.params.y;
    let kd = u.params.z;
    let ks = u.params.w;
    let s = max(u.shin.x, 1.0);

    let diffuseTint = vec3f(0.85, 0.25, 0.20);
    let specularTint = vec3f(1.0, 1.0, 1.0);

    let k_d = diffuseTint * kd;
    let k_a = k_d;
    let k_s = specularTint * ks;

    let L_ra = k_a * La;

    let ndotl = max(dot(n, omega_i), 0.0);
    let L_rd = k_d * Le * ndotl;

    var L_rs = vec3f(0.0);
    if ndotl > 0.0 {
        let w_r = reflect(-omega_i, n);
        let spec = pow(max(dot(w_r, w_o), 0.0), s);
        L_rs = k_s * Le * spec;
    }

    o.col = vec4f(L_ra + L_rd + L_rs, 1.0);
    return o;
}

@fragment
fn main_fs(@location(0)c: vec4f) -> @location(0) vec4f {
    return c;
}
