struct Uniforms {
    modelViewProjection: mat4x4f,
};

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;

struct VOut {
    @builtin(position)
    position: vec4f,
  @location(0)
    color: vec4f,
};

@vertex
fn main_vs(@location(0)inputPosition: vec3f) -> VOut {
    var output: VOut;

    output.position = uniforms.modelViewProjection * vec4f(inputPosition, 1.0);

    let color = 0.5 * inputPosition + vec3f(0.5, 0.5, 0.5);
    output.color = vec4f(color, 1.0);

    return output;
}

@fragment
fn main_fs(@location(0)color: vec4f) -> @location(0) vec4f {

    return color;
}
