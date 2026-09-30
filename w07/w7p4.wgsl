struct Uniforms {
    modelViewProjection: mat4x4f,
    textureMatrix: mat4x4f,
    eye: vec3f,
    reflective: u32,
}

const pi = radians(180.0);

@group(0) @binding(0) var<uniform> uniforms: Uniforms;
@group(0) @binding(1) var mySampler: sampler;
@group(0) @binding(2) var cubeMap: texture_cube<f32>;
@group(0) @binding(3) var normalSampler: sampler;
@group(0) @binding(4) var normalMap: texture_2d<f32>;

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

fn rotate_to_normal(n: vec3f, v: vec3f) -> vec3f {
    let normalZSign = sign(n.z + 1.0e-16);
    let a = -1.0 / (1.0 + abs(n.z));
    let b = n.x * n.y * a;
    return vec3f(1.0 + n.x * n.x * a, b, -normalZSign * n.x) * v.x
         + vec3f(normalZSign * b, normalZSign * (1.0 + n.y * n.y * a), -n.y) * v.y
         + n * v.z;
}

@fragment
fn main_fs(@location(0)textureCoordinates: vec4f) -> @location(0) vec4f {

    let u = 0.5 - atan2(textureCoordinates.z, textureCoordinates.x) / (2.0 * pi);
    let v = 0.5 + acos(textureCoordinates.y) / pi;

    var normal = textureSample(normalMap, normalSampler, vec2f(u, v)).xyz;
    normal = normal * 2.0 - 1.0;

    normal = normalize(rotate_to_normal(normalize(textureCoordinates.xyz), normal.xyz));

    let coordinate = normalize(textureCoordinates.xyz);

    let incident = normalize(textureCoordinates.xyz - uniforms.eye);
    let reflectionDirection = reflect(incident, normalize(normal));

    let finalCoordinate = select(coordinate, reflectionDirection, uniforms.reflective == 1u);

    let textureColor = textureSample(cubeMap, mySampler, finalCoordinate);
    return textureColor;
}
