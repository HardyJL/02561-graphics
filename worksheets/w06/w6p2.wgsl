struct Uniforms {
    modelViewProjection: mat4x4<f32>,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var ourSampler: sampler;
@group(0) @binding(2) var ourTexture: texture_2d<f32>;

struct VSOut {
    @builtin(position)
    position: vec4<f32>,
  @location(0)
    textureCoordinates: vec2<f32>,
};

@vertex
fn main_vs(
  @location(0)inputPosition: vec3<f32>,
  @location(1) inputTextureCoordinates: vec2<f32>
) -> VSOut {
    var output: VSOut;

    output.position = uniforms.modelViewProjection * vec4<f32>(inputPosition, 1.0);

    output.textureCoordinates = inputTextureCoordinates;

    return output;
}

@fragment
fn main_fs(@location(0)textureCoordinates: vec2<f32>) -> @location(0) vec4<f32> {

    return textureSample(ourTexture, ourSampler, textureCoordinates);
}
