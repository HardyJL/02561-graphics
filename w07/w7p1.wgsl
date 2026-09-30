struct Uniforms {
    modelViewProjection: mat4x4<f32>,
};

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var mySampler: sampler;
@group(0) @binding(2) var cubeMap: texture_cube<f32>;

struct VSOut {
    @builtin(position)
    position: vec4<f32>,
  @location(0)
    worldNormal: vec3<f32>,
};

@vertex
fn main_vs(@location(0)inputPosition: vec3<f32>) -> VSOut {
    var output: VSOut;

    output.position = uniforms.modelViewProjection * vec4<f32>(inputPosition, 1.0);

    output.worldNormal = inputPosition;

    return output;
}

@fragment
fn main_fs(@location(0)worldNormal: vec3<f32>) -> @location(0) vec4<f32> {

    let direction = normalize(worldNormal);
    return textureSample(cubeMap, mySampler, direction);
}
