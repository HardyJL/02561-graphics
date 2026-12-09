struct Uniforms {
    modelViewProjection: array<mat4x4f, 3>,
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
fn main_vs(
  @location(0)inputPosition: vec3f,
  @location(1) inputColor: vec4f,
  @builtin(instance_index) instance: u32
) -> VSOut {
    var output: VSOut;

    output.position = uniforms.modelViewProjection[instance] * vec4f(inputPosition, 1.0);

    output.color = inputColor;
    return output;
}

@fragment
fn main_fs(@location(0)color: vec4f) -> @location(0) vec4f {

    return color;
}
