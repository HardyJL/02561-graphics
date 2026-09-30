struct Uniforms {
    modelViewProjection: mat4x4f,
    visibility: f32,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var ourSampler: sampler;
@group(0) @binding(2) var ourTexture: texture_2d<f32>;

struct VSOut {
    @builtin(position)
    position: vec4f,
  @location(0)
    textureCoordinates: vec2f,
};

@vertex
fn main_vs(
  @location(0)inputPosition: vec4f,
  @location(1) textureCoordinates: vec2f,
  @builtin(instance_index) instance: u32
) -> VSOut {
    var output: VSOut;
    output.position = uniforms.modelViewProjection * inputPosition;
    output.textureCoordinates = textureCoordinates;
    return output;
}

@fragment
fn main_fs(@location(0)textureCoordinates: vec2f) -> @location(0) vec4f {
    let textureColor = textureSample(ourTexture, ourSampler, textureCoordinates);
    let visibility = uniforms.visibility;
    return textureColor * vec4f(visibility, visibility, visibility, 1.0);
}
