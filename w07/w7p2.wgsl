struct Uniforms {
    modelViewProjection: mat4x4f,
    textureMatrix: mat4x4f,
}

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var mySampler: sampler;
@group(0) @binding(2) var cubeMap: texture_cube<f32>;

struct VSOut {
    @builtin(position)
    position: vec4f,
  @location(0)
    textureVector: vec4f,
}

@vertex
fn main_vs(@location(0)inputPosition: vec3f) -> VSOut {
    var output: VSOut;

    let positionVector4 = vec4f(inputPosition, 1.0);

    output.position = uniforms.modelViewProjection * positionVector4;

    output.textureVector = uniforms.textureMatrix * positionVector4;

    return output;
}

@fragment
fn main_fs(@location(0)textureVector: vec4f) -> @location(0) vec4f {

    var direction = textureVector.xyz;

    if textureVector.w != 0.0 {
        direction = direction / textureVector.w;
    }

    direction = normalize(direction);
    return textureSample(cubeMap, mySampler, direction);
}
