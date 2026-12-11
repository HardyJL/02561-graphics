struct Uniforms {
    modelViewProjection: mat4x4f,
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

    let l = vec3f(0.0, 0.0, 1.0);

    let Le = vec3f(1.0, 1.0, 1.0);

    let kd = vec3f(0.20, 0.55, 1.00);

    let normalDotLight = max(dot(n, l), 0.0);
    let Ld = kd * Le * normalDotLight;

    output.color = vec4f(Ld, 1.0);
    return output;
}

@fragment
fn main_fs(@location(0)color: vec4f) -> @location(0) vec4f {

    return color;
}
