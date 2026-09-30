struct Uniforms {
    offset: f32,
};
@group(0) @binding(0) var<uniform> uniforms: Uniforms;

struct VSOut {
    @builtin(position)
    position: vec4f,
    @location(0)
    color: vec3f,
};

@vertex
fn main_vs(@location(0)inPos: vec2f, @location(1) inColor: vec3f) -> VSOut {
    var vsOut: VSOut;
    let cos_offset = cos(uniforms.offset);
    let sin_offset = sin(uniforms.offset);
    let rotatedPos = vec2f(
        inPos.x * cos_offset - inPos.y * sin_offset,
        inPos.x * sin_offset + inPos.y * cos_offset
    );
    vsOut.position = vec4f(rotatedPos, 0.0, 1.0);
    vsOut.color = inColor;
    return vsOut;
}

@fragment
fn main_fs(@location(0)inColor: vec3f) -> @location(0) vec4f {
    return vec4f(inColor, 1.0);
}
