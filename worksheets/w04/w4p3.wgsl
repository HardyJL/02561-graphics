struct Uniforms {
    mvp: mat4x4f,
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

    let l = vec3f(0.0, 0.0, 1.0);

    let Le = vec3f(1.0, 1.0, 1.0);

    let kd = vec3f(0.20, 0.55, 1.00);

    let ndotl = max(dot(n, l), 0.0);
    let Ld = kd * Le * ndotl;

    o.col = vec4f(Ld, 1.0);
    return o;
}

@fragment
fn main_fs(@location(0)c: vec4f) -> @location(0) vec4f {

    return c;
}
