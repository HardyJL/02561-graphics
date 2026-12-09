struct Uniforms {
    modelViewProjection: mat4x4f,
    textureMatrix: mat4x4f,
    eye: vec3f,
    reflective: u32,
}

const pi = radians(180.0);

@group(0) @binding(0)
var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var mySampler: sampler;
@group(0) @binding(2) var cubeMap: texture_cube<f32>;

struct VSOut {
    @builtin(position)
    position: vec4f,
    @location(0)
    textureCoordinates: vec4f,
}

@vertex
fn main_vs(@location(0)inputPosition: vec4f, @builtin(instance_index) instance: u32) -> VSOut {
    var vertexShaderOutput: VSOut;

    vertexShaderOutput.position = uniforms.modelViewProjection * inputPosition;

    vertexShaderOutput.textureCoordinates = uniforms.textureMatrix * inputPosition;
    return vertexShaderOutput;
}

@fragment
fn main_fs(@location(0)textureCoordinates: vec4f) -> @location(0) vec4f {

    let coordinate = normalize(textureCoordinates.xyz);

    let incident = normalize(textureCoordinates.xyz - uniforms.eye);

    let reflectionDirection = reflect(incident, coordinate);

    let finalCoordinate = select(coordinate, reflectionDirection, uniforms.reflective == 1u);

    let textureColor = textureSample(cubeMap, mySampler, finalCoordinate);
    return textureColor;
}
