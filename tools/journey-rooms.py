"""Builds the rooms behind the doors of the learning game in Blender, lights them, and bakes the light into one picture each.

blender --background --factory-startup --python tools/journey-rooms.py -- [--fast] [--gpu] [room ...]

Writes reading-room/journey-rooms/<room>.bin (shape) and <room>.webp (colour and light), which journey-3d.js draws.
One unit is one unit of the map, x runs east, y up and z south. A traveller is fifty units high.
The south side of a room is left open, so the viewer looks in as into a doll's house.
"""
import json, math, random, struct, sys, tempfile, time
from pathlib import Path
import bmesh, bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent.parent / "reading-room"
OUT, FONT, TAU, S = ROOT / "journey-rooms", ROOT / "naskh.ttf", math.tau, .01
args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
FAST = "--fast" in args
SIZE, SAMPLES = (1024, 24) if FAST else (2048, 20)


GPU = "--gpu" in args
if GPU:
    cycles = bpy.context.preferences.addons["cycles"].preferences
    cycles.compute_device_type = "ONEAPI"
    cycles.get_devices()
    for device in cycles.devices:
        device.use = device.type == "ONEAPI"
        print("DEVICE", device.name, device.type, device.use, flush=True)


def rgb(text):
    return np.array([int(text[i:i + 2], 16) / 255 for i in (1, 3, 5)])


CREAM, GOLD, WOOD, DARK, TEAL, NAVY, BRICK, SAGE, SAND, LIME, PLUM = (rgb(c) for c in (
    "#f7ecd6", "#d9a748", "#a06f48", "#6a4a36", "#3f8f8a", "#3d5f8c", "#b9593f", "#7fa07a", "#e2c79c", "#fbf5e8", "#7a5a86"))

# ---------- patterns, drawn as pictures ----------


def grid(w, h):
    y, x = np.mgrid[0:h, 0:w]
    return (x + .5) / w, (y + .5) / h


def paint(base, mask, color):
    m = np.clip(mask, 0, 1)[..., None]
    return base * (1 - m) + np.asarray(color) * m


def edge(d, width=.012):
    return np.clip(.5 - d / width, 0, 1)


def star(x, y):
    a, b = np.abs(x), np.abs(y)
    return np.minimum(np.maximum(a, b), (a + b) * .7071)


def zellij(a, b, c, line=LIME, n=512):
    """Eight-pointed stars with crosses between them."""
    x, y = grid(n, n)
    u, v = x - .5, y - .5
    out = np.ones((n, n, 3)) * b
    s = star(u, v)
    out = paint(out, edge(s - .385), line)
    out = paint(out, edge(s - .362), a)
    out = paint(out, edge(s - .20), line)
    out = paint(out, edge(s - .178), c)
    out = paint(out, edge(s - .075), line)
    q = np.maximum(np.abs(np.abs(u) - .5), np.abs(np.abs(v) - .5))
    k = star(np.abs(u) - .5, np.abs(v) - .5)
    out = paint(out, edge(k - .13), line)
    out = paint(out, edge(k - .108), c)
    return paint(out, edge(q - .03), line)


def slabs(a, b, n=512):
    """Large stone squares set on the slant, with small dark ones at the corners."""
    x, y = grid(n, n)
    u, v = np.abs(x - .5), np.abs(y - .5)
    out = np.ones((n, n, 3)) * a
    out = paint(out, edge(np.abs(np.maximum(u, v) - .5) - .006), a * .72)
    k = np.maximum(np.abs(u - .5), np.abs(v - .5)) if False else np.abs(u - .5) + np.abs(v - .5)
    out = paint(out, edge(k - .155), a * .72)
    out = paint(out, edge(k - .14), b)
    r = np.random.default_rng(4)
    cloud = sum(np.kron(r.random((2 ** p, 2 ** p)), np.ones((n // 2 ** p, n // 2 ** p))) / 2 ** (6 - p) for p in (3, 4, 5, 6))
    return out * (1 + .05 * (cloud / cloud.max() - .5)[..., None])


def planks(color, n=512):
    x, y = grid(n, n)
    row = np.floor(y * 5)
    r = np.random.default_rng(8)
    shade, shift = r.random(5)[row.astype(int)], r.random(5)[row.astype(int)]
    grain = np.sin((y * 5 % 1) * 38 + 2.2 * np.sin(x * TAU * 2 + shift * 9) + 1.1 * np.sin(x * TAU * 5 + shift * 31))
    gap = np.minimum(y * 5 % 1, 1 - y * 5 % 1)
    seam = np.abs((x + shift) % 1 - .5)
    out = np.ones((n, n, 3)) * color * (.86 + .22 * shade + .055 * grain)[..., None]
    return paint(out, np.maximum(edge(gap - .02, .02), edge(seam - .003, .006)), color * .45)


def carpet(field, frame, accent, light, seed=1, w=1024, h=720):
    """A border of stars, a lobed medallion with corners to match, and a field of small flowers."""
    x, y = grid(w, h)
    k = w / h
    px, py = (x - .5) * k, y - .5
    din = np.minimum(k / 2 - np.abs(px), .5 - np.abs(py))
    out = np.ones((h, w, 3)) * field
    # Small flowers in the field, set in rows that alternate.
    q = .062
    row = np.floor(py / q)
    fx, fy = (px / q + .5 * (row % 2)) % 1 - .5, (py / q) % 1 - .5
    a, r = np.arctan2(fy, fx), np.hypot(fx, fy)
    out = paint(out, edge(r - .20 * (1 + .35 * np.cos(a * 5)), .06), field * .55 + accent * .45)
    out = paint(out, edge(r - .06, .06), light)

    def medal(cx, cy, s):
        nonlocal out
        dx, dy = (px - cx) / 1.25, py - cy
        a, r = np.arctan2(dy, dx), np.hypot(dx, dy) / s
        lobe = 1 + .09 * np.abs(np.cos(a * 8)) + .05 * np.cos(a * 4)
        for size, col in ((1.06, light), (1.0, frame), (.80, light), (.76, accent), (.50, light), (.465, frame), (.26, light), (.22, field)):
            out = paint(out, edge(r - size * lobe, .02), col)
        out = paint(out, edge(np.abs(r / lobe - .88) - .025 * (1 + np.cos(a * 32)), .02), accent)
        out = paint(out, edge(np.abs(r / lobe - .63) - .05 * np.maximum(0, np.cos(a * 16)), .02), light)
    medal(0, 0, .245)
    for sx in (-1, 1):
        for sy in (-1, 1):
            medal(sx * (k / 2 - .115), sy * (.5 - .115), .17)
    for size, col in ((.118, light), (.112, frame), (.030, light), (.024, accent)):
        out = paint(out, edge(din - size, .003), col)
    along = np.where(k / 2 - np.abs(px) < .5 - np.abs(py), py, px)
    t, d = (along / .082) % 1 - .5, (din - .071) / .082
    band = (din > .034) & (din < .108)
    s = star(t, d)
    out = paint(out, edge(s - .36, .05) * band, light)
    out = paint(out, edge(s - .28, .05) * band, accent)
    out = paint(out, edge(s - .12, .05) * band, field)
    r2 = np.random.default_rng(seed)
    weave = 1 + .05 * (r2.random((h, w)) - .5) + .02 * np.sin(y * h * math.pi / 2)
    return np.clip(out * weave[..., None], 0, 1)


def medallion(a, b, c, light, n=1024):
    """A floor of inlaid marble: a great star with rays."""
    x, y = grid(n, n)
    u, v = (x - .5) * 2, (y - .5) * 2
    r, t = np.hypot(u, v), np.arctan2(v, u)
    out = np.ones((n, n, 3)) * a
    for k, (size, col) in enumerate(((.97, light), (.95, b), (.86, light), (.845, a), (.70, light), (.685, c), (.52, light), (.505, a), (.30, light), (.285, b), (.12, light), (.10, c))):
        turn = t + (k // 2 % 2) * TAU / 16
        points = np.cos(((turn / TAU * 8 + .5) % 1 - .5) * TAU / 8)
        star8 = r * points / (.80 + .20 * np.abs(((turn / TAU * 16) % 1) * 2 - 1))
        out = paint(out, edge((r if k < 2 else star8) - size, .006), col)
    return out


def spines(n=256):
    x, y = grid(n, n)
    base = np.ones((n, n, 3))
    for at in (.12, .2, .8, .88):
        base = paint(base, edge(np.abs(x - at) - .012, .01), GOLD * 1.05)
    return paint(base, edge(star((x - .5), (y - .5) * .6) - .09, .02), GOLD)


# ---------- surfaces ----------
materials, target = {}, None


def surface(key, color=None, image=None, glow=0, rough=.05):
    if key in materials:
        return materials[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    nodes, link = m.node_tree.nodes, m.node_tree.links.new
    nodes.clear()
    end, bsdf = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeBsdfDiffuse")
    if glow:
        bsdf = nodes.new("ShaderNodeEmission")
        bsdf.inputs["Strength"].default_value = glow
    link(bsdf.outputs[0], end.inputs[0])
    if image is not None:
        h, w = image.shape[:2]
        img = bpy.data.images.new(key, w, h)
        img.pixels.foreach_set(np.concatenate([np.clip(image[::-1], 0, 1), np.ones((h, w, 1))], 2).astype(np.float32).ravel())
        img.pack()
        tex, uv = nodes.new("ShaderNodeTexImage"), nodes.new("ShaderNodeUVMap")
        tex.image, uv.uv_map = img, "pattern"
        link(uv.outputs[0], tex.inputs[0])
        out = tex.outputs[0]
    else:
        out = nodes.new("ShaderNodeRGB").outputs[0]
        out.default_value = (*[(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in color], 1)
    if rough and not glow:  # a little unevenness, as in hand-made things
        noise, ramp, mix = nodes.new("ShaderNodeTexNoise"), nodes.new("ShaderNodeMapRange"), nodes.new("ShaderNodeMix")
        noise.inputs["Scale"].default_value = 3.1
        noise.inputs["Detail"].default_value = 5
        ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = 1 - rough * 2.4, 1 + rough
        mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
        mix.inputs["Factor"].default_value = 1
        link(nodes.new("ShaderNodeNewGeometry").outputs["Position"], noise.inputs["Vector"])
        link(noise.outputs[0], ramp.inputs["Value"])
        link(out, mix.inputs["A"])
        link(ramp.outputs[0], mix.inputs["B"])
        out = mix.outputs["Result"]
    link(out, bsdf.inputs["Color"])
    materials[key] = m
    return m


def solid(color, name=None):
    return surface(name or "c%02x%02x%02x" % tuple(int(max(0, min(1, c)) * 255) for c in color), color)


# ---------- shapes, in map units ----------
class Room:
    def __init__(self, w, d, h):
        self.w, self.d, self.h, self.parts, self.spots, self.lamps = w, d, h, [], {}, []
        self.move = [Matrix.Identity(4)]

    def at(self, x, y, z, turn=0, s=1):
        """Everything inside the with block is moved, turned and scaled."""
        room = self

        class Here:
            def __enter__(self):
                room.move.append(room.move[-1] @ Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, "Y") @ Matrix.Scale(s, 4))

            def __exit__(self, *_):
                room.move.pop()
        return Here()

    def add(self, bm, mat, period=None, planar=None, hide=(), unseen=False):
        """period: pattern size in units for a pattern laid over every side. planar: a pattern stretched once over the top."""
        if hide:
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(f.normal.dot(Vector(n)) > .9 for n in hide)], context="FACES")
        uv = bm.loops.layers.uv.new("pattern")
        for f in bm.faces:
            f.normal_update()
            n = [abs(c) for c in f.normal]
            for loop in f.loops:
                p = loop.vert.co
                if planar:
                    loop[uv].uv = (p.x / planar[0] + .5, .5 - p.z / planar[1])
                elif period:
                    loop[uv].uv = (p.x / period, -p.z / period) if n[1] >= max(n[0], n[2]) else (p.x / period, p.y / period) if n[2] >= n[0] else (p.z / period, p.y / period)
                else:
                    loop[uv].uv = (0, 0)
        bmesh.ops.transform(bm, matrix=self.move[-1], verts=bm.verts)
        mesh = bpy.data.meshes.new("part")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(mat)
        for v in mesh.vertices:
            v.co = (v.co.x * S, -v.co.z * S, v.co.y * S)
        ob = bpy.data.objects.new("part", mesh)
        bpy.context.collection.objects.link(ob)
        if not unseen:  # what is unseen only keeps light out
            self.parts.append(ob)
        return ob

    # -- basic solids
    def box(self, x, y, z, w, h, d, mat, bevel=0, turn=0, period=None, hide=((0, -1, 0),), planar=None):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w, h, d), verts=bm.verts)
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges, offset=min(bevel, w * .45, h * .45, d * .45), segments=2, affect="EDGES")
        with self.at(x, y + h / 2, z, turn):
            return self.add(bm, mat, period, planar, hide)

    def lathe(self, x, y, z, profile, mat, n=20, flat=1, close=True, period=None):
        bm, rings = bmesh.new(), []
        for r, h in profile:
            rings.append([bm.verts.new((math.cos(i / n * TAU) * r, h, math.sin(i / n * TAU) * r * flat)) for i in range(n)])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                k = (i + 1) % n
                bm.faces.new((a[k], a[i], b[i], b[k]))
        if close:
            bm.faces.new(list(reversed(rings[-1])))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.02)
        bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=.01)
        for f in bm.faces:
            f.smooth = True
        with self.at(x, y, z):
            return self.add(bm, mat, period)

    def arch_shape(self, w, h, n=9):
        half = [(w / 2 * (1 - t * t * (.35 + .65 * t)), h * (.56 + .66 * t * (1 - t) + .44 * t * t)) for t in (i / n for i in range(n + 1))]
        half[-1] = (0, h)
        return [(w / 2, 0)] + half + [(-x, y) for x, y in reversed(half[:-1])] + [(-w / 2, 0)]

    def arch(self, x, y, z, w, h, deep, mat):
        """A flat slab in the shape of a pointed arch, facing south."""
        bm = bmesh.new()
        pts = self.arch_shape(w, h)
        a, b = [bm.verts.new((p, q, deep)) for p, q in pts], [bm.verts.new((p, q, 0)) for p, q in pts]
        bm.faces.new(a)
        for i in range(len(pts)):
            k = (i + 1) % len(pts)
            bm.faces.new((b[i], b[k], a[k], a[i]))
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
        with self.at(x, y, z):
            return self.add(bm, mat)

    def wall(self, x, z, length, turn, mat, holes=(), thick=12, dado=None, top=0):
        """A wall that faces south before it is turned. Holes are (middle, sill, width, height, lattice)."""
        h = self.h
        with self.at(x, 0, z, turn):
            xs = -length / 2
            for c, sill, w, tall, lattice in sorted(holes) + [(length / 2, 0, 0, 0, None)]:
                if c - w / 2 - xs > .1:  # the sides of a hole are drawn with its arch
                    self.box((xs + c - w / 2) / 2, 0, 0, c - w / 2 - xs, h, thick, mat, hide=((0, -1, 0), (0, 1, 0), (0, 0, -1)) + (((1, 0, 0),) if w else ()) + (((-1, 0, 0),) if xs > -length / 2 else ()))
                if w:
                    self.over(c, sill, w, tall, h, thick, mat)
                    if sill:
                        self.box(c, 0, 0, w, sill, thick, mat, hide=((0, -1, 0), (0, 0, -1)))
                        self.box(c, sill, 2, w + 8, 3, thick + 4, solid(LIME * .97), 1)
                    if lattice:
                        self.lattice(c, sill + (3 if sill else 0), w, tall, lattice)
                xs = c + w / 2
            self.box(0, h, 0, length + 6, 7 + top, thick + 7, solid(LIME * .96), hide=((0, 0, -1), (0, -1, 0)))
            if dado:
                xs = -length / 2
                low = [q for q in sorted(holes) if q[1] < 40]
                for c, sill, w, tall, _ in low + [(length / 2, 0, 0, 0, None)]:
                    if c - w / 2 - xs > 2:
                        m, long = (xs + c - w / 2) / 2, c - w / 2 - xs
                        self.box(m, 0, thick / 2 + .8, long, 40, 1.8, dado, period=26, hide=((0, -1, 0), (0, 0, -1)))
                        self.box(m, 40, thick / 2 + 1, long, 3, 3.4, solid(GOLD * .95), .8, hide=((0, 0, -1),))
                        self.box(m, 0, thick / 2 + 1, long, 5, 3.6, solid(WOOD * .8), .8, hide=((0, -1, 0), (0, 0, -1)))
                    xs = c + w / 2

    def over(self, c, sill, w, tall, h, thick, mat):
        """The masonry above an arched hole, and the depth of the arch."""
        pts = [(p, q + sill) for p, q in self.arch_shape(w, tall)][1:-1]
        for part in ("face", "depth", "back"):
            bm = bmesh.new()
            if part == "face":
                quads = [((b[0], b[1], thick / 2), (a[0], a[1], thick / 2), (a[0], h, thick / 2), (b[0], h, thick / 2)) for a, b in zip(pts, pts[1:])]
            elif part == "depth":
                full = [(w / 2, sill)] + pts + [(-w / 2, sill)]
                quads = [((a[0], a[1], -thick / 2), (a[0], a[1], thick / 2), (b[0], b[1], thick / 2), (b[0], b[1], -thick / 2)) for a, b in zip(full, full[1:])]
            else:  # nobody sees it, but no light may pass above the arch
                quads = [((-w / 2, h, -thick / 2), (w / 2, h, -thick / 2), (w / 2, pts[0][1], -thick / 2), (-w / 2, pts[0][1], -thick / 2))]
            for q in quads:
                if (Vector(q[0]) - Vector(q[1])).length > .01:
                    bm.faces.new([bm.verts.new(v) for v in q])
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.01)
            with self.at(c, 0, 0):
                self.add(bm, mat, unseen=part == "back")

    def lattice(self, c, y, w, tall, kind):
        """A turned wooden screen, which throws a pattern of light on the floor."""
        mat, inside = solid(WOOD * .72), lambda x, q: q < tall * .56 or abs(x) < w / 2 * max(0, 1 - ((q / tall - .56) / .44)) ** .62
        step = 7.6 if kind == "fine" else 11
        for x in np.arange(-w / 2 + step / 2, w / 2, step):
            top = max((q for q in np.arange(0, tall, 1.5) if inside(x, q)), default=0)
            self.box(c + x, y, 0, 1.7, top, 1.7, mat, hide=((0, -1, 0), (0, 1, 0), (0, 0, -1)))
        for q in np.arange(step / 2, tall, step):
            half = max((x for x in np.arange(0, w / 2, 1.5) if inside(x, q)), default=0)
            if half > 3:
                self.box(c, y + q, 0, half * 2, 1.7, 1.7, mat, hide=((1, 0, 0), (-1, 0, 0), (0, 0, -1)))
        pts = self.arch_shape(w, tall)
        for s in (-1, 1):
            self.box(c + s * (w / 2 - 1.2), y, .4, 2.4, tall * .56, 4, mat, hide=((0, -1, 0), (0, 0, -1)))

    # -- furniture
    def rug(self, x, z, w, d, image, turn=0, y=.0):
        with self.at(x, y, z, turn):
            self.box(0, 0, 0, w, 1.3, d, image, .5, planar=(w, d))
            for s in (-1, 1):
                self.box(s * (w / 2 + 2.4), 0, 0, 5, .6, d - 4, solid(CREAM * .93))

    def cushion(self, x, y, z, size, color, turn=0, flat=.34, round_=False):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=5, use_grid_fill=True)
        for v in bm.verts:
            p = v.co * 2
            if round_:
                l = max(abs(p.x), abs(p.z)) or 1
                k = math.hypot(p.x, p.z) or 1
                p = Vector((p.x * l / k, p.y, p.z * l / k))
                r = min(1, math.hypot(p.x, p.z))
                puff = (1 - r ** 4) * .55 + .45
            else:
                puff = (1 - p.x ** 6) * (1 - p.z ** 6)
                puff = .16 + .84 * max(0, puff) ** .5
            v.co = Vector((p.x * size / 2, (p.y * puff + 1) * size * flat / 2, p.z * size / 2))
        for f in bm.faces:
            f.smooth = True
        with self.at(x, y, z, turn):
            self.add(bm, solid(color), hide=((0, -1, 0),))

    def books(self, x, y, z, w, tall, deep, r, lying=True):
        """Bound books, mostly lying flat in piles as manuscripts were kept."""
        inks = [BRICK, NAVY, TEAL, WOOD, DARK, SAGE * .85, PLUM, GOLD * .85, CREAM * .86]
        at = x - w / 2
        while at < x + w / 2 - 5:
            if lying or r.random() < .6:
                long = min(r.uniform(15, 21), x + w / 2 - at)
                if long < 9:
                    break
                up = 0
                for _ in range(r.randint(1, 6)):
                    t = r.uniform(3, 5.6)
                    if up + t > tall:
                        break
                    c = inks[r.randrange(len(inks))] * r.uniform(.85, 1.08)
                    with self.at(at + long / 2 + r.uniform(-.8, .8), y + up, z + r.uniform(-.6, 1), r.uniform(-.05, .05)):
                        self.box(0, 0, 0, long - 1.6, t, deep, solid(np.round(c * 24) / 24), .5, hide=((0, -1, 0), (0, 0, -1)))
                        self.box(0, t * .18, deep / 2 + .12, long - 3, t * .64, .3, solid(CREAM * .92), hide=((0, 0, -1), (0, -1, 0), (0, 1, 0)))
                    up += t
                at += long + r.uniform(.5, 3)
            else:
                for _ in range(r.randint(3, 6)):
                    t = r.uniform(3, 5)
                    if at + t > x + w / 2:
                        break
                    c = inks[r.randrange(len(inks))] * r.uniform(.85, 1.08)
                    self.box(at + t / 2, y, z, t - .3, tall * r.uniform(.72, .92), deep * .9, solid(np.round(c * 24) / 24), .5, hide=((0, -1, 0), (0, 0, -1)))
                    at += t
                at += 2

    def shelf(self, x, z, w, h, turn=0, rows=4, deep=17, seed=1, y=0, lying=True, full=True):
        r, wood = random.Random(seed), surface("shelfwood", image=planks(WOOD * .92))
        with self.at(x, y, z, turn):
            self.box(0, 0, -deep / 2 + 1, w, h, 2, solid(DARK * .8), hide=((0, -1, 0), (0, 0, -1)))
            for s in (-1, 1):
                self.box(s * (w / 2 - 1.5), 0, 0, 3, h, deep, wood, .6, period=60)
            n = max(1, round(w / 62))
            for i in range(1, n):
                self.box(-w / 2 + w * i / n, 0, 0, 2, h, deep - 1, wood, period=60)
            for j in range(rows + 1):
                self.box(0, (h - 3) * j / rows, 0, w, 3, deep, wood, .6, period=60)
            self.box(0, h, 0, w + 5, 4, deep + 5, wood, 1.2, period=60)
            if full:
                for j in range(rows):
                    for i in range(n):
                        self.books(-w / 2 + w * (i + .5) / n, (h - 3) * j / rows + 3, .6, w / n - 7, (h - 3) / rows - 6, deep - 4, r, lying)

    def rest(self, x, z, turn=0, book=True, y=0, s=1):
        """A folding book-rest."""
        with self.at(x, y, z, turn, s):
            wood = solid(WOOD)
            for side in (-1, 1):
                bm = bmesh.new()
                a, b = Vector((-side * 9, 0, 0)), Vector((side * 12, 25, 0))
                q = Vector((1.1, .9 * -side, 0))
                v = [bm.verts.new(p + Vector((0, 0, zz))) for zz in (-8.5, 8.5) for p in (a - q, a + q, b + q, b - q)]
                for f in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
                    bm.faces.new([v[i] for i in f])
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                self.add(bm, wood)
            if book:
                for side in (-1, 1):
                    for lift, col, wide in ((0, BRICK, 1), (.8, CREAM, .93)):
                        bm = bmesh.new()
                        a, b = Vector((side * .4, 13.4 + lift, 0)), Vector((side * 11.5 * wide, 25.4 + lift + (.0 if lift else 0), 0))
                        v = [bm.verts.new(p + Vector((0, 0, zz * wide))) for zz in (-8, 8) for p in (a, b)]
                        f = bm.faces.new((v[0], v[1], v[3], v[2]))
                        f.normal_update()
                        if f.normal.y < 0:
                            f.normal_flip()
                        self.add(bm, solid(col))
                    for i in range(5):  # rows of writing
                        with self.at(side * 6, 20.4, -4.6 + i * 2.3):
                            bm = bmesh.new()
                            v = [bm.verts.new(p) for p in ((-3.6 * 1, -3.6 * side, .35), (3.6, 3.6 * side, .35), (3.6, 3.6 * side, -.35), (-3.6, -3.6 * side, -.35))]
                            bm.faces.new(v)
                            self.add(bm, solid(DARK * .9))

    def desk(self, x, z, w=46, d=24, turn=0, h=17, papers=True):
        with self.at(x, 0, z, turn):
            wood = surface("shelfwood", image=planks(WOOD * .92))
            self.box(0, h - 3, 0, w, 3, d, wood, .8, period=60, hide=())
            for sx in (-1, 1):
                for sz in (-1, 1):
                    self.box(sx * (w / 2 - 3), 0, sz * (d / 2 - 3), 3.4, h - 3, 3.4, wood, .5)
            self.box(0, h - 7, 0, w - 8, 4, d - 6, wood, period=60)
            if papers:
                self.box(-w * .16, h, 1, 15, .5, 11, solid(CREAM), 0, .12)
                self.box(-w * .12, h + .5, 0, 15, .5, 11, solid(LIME), 0, -.08)
                for i in range(5):
                    self.box(-w * .12, h + 1, -3.6 + i * 1.7, 10, .12, .55, solid(DARK), 0, -.08)
                self.lathe(w * .28, h, -4, [(2.6, 0), (3, 2.4), (1.6, 4), (2, 4.8), (0, 4.8)], solid(NAVY), 12)
                self.box(w * .28 - 1, h, 4, .7, .6, 13, solid(WOOD * .6), 0, .5)

    def lamp(self, x, z, h=44, power=1.0, y=0):
        """A brass stand with a lantern."""
        brass = solid(GOLD * .9)
        self.lathe(x, y, z, [(8, 0), (8.4, 1.6), (3, 4), (1.4, 7), (1.2, h - 14), (3.6, h - 11), (4.6, h - 10)], brass, 14)
        self.flame(x, y + h - 10, z, power)

    def flame(self, x, y, z, power=1.0):
        brass, r = solid(GOLD * .9), 4.4
        self.lathe(x, y, z, [(2.4, 1), (3.1, 4), (2.6, 8), (1.2, 10.5), (0, 11)], surface("flame", rgb("#ffcf7a"), glow=9), 10)
        for i in range(6):
            self.box(x + math.cos(i / 6 * TAU) * r, y, z + math.sin(i / 6 * TAU) * r, .8, 12, .8, brass)
        self.lathe(x, y + 12, z, [(5.4, 0), (4.6, 2), (2, 5), (.8, 6.5), (0, 9)], brass, 12)
        self.lamps.append((x, y + 6, z, power))

    def bracket(self, x, y, z, out=(0, 0, 1), power=.8):
        """A lantern on an arm from the wall."""
        brass = solid(GOLD * .85)
        ox, _, oz = out
        self.box(x + ox * 6, y + 14, z + oz * 6, 1.4 + abs(ox) * 12, 1.4, 1.4 + abs(oz) * 12, brass, hide=())
        self.box(x + ox * 11, y + 9, z + oz * 11, .7, 5, .7, brass, hide=())
        self.flame(x + ox * 11, y - 7, z + oz * 11, power)

    def jar(self, x, z, s=1.0, color=BRICK, y=0):
        self.lathe(x, y, z, [(a * s, b * s) for a, b in ((4, 0), (8, 5), (9.4, 11), (7.4, 18), (4, 22), (4.4, 25), (5.4, 26.5), (4, 26.5), (3.4, 23))], solid(color), 18)

    def plant(self, x, z, s=1.0, seed=1, pot=BRICK, tall=False, bloom=None, y=0):
        r = random.Random(seed)
        self.lathe(x, y, z, [(a * s, b * s) for a, b in ((7, 0), (10, 11), (11.4, 12), (11.4, 14.6), (9.6, 14.6), (9.4, 12.6), (0, 12.6))], solid(pot), 18)
        base = y + (13 + (26 if tall else 0)) * s
        if tall:
            self.lathe(x, y + 11 * s, z, [(1.8 * s, 0), (1.4 * s, 30 * s)], solid(WOOD * .8), 8)
        for i in range(9 if tall else 7):
            a, q = i * 2.4, (0 if i == 0 else r.uniform(5, 9) * s)
            bm = bmesh.new()
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
            size, off = r.uniform(6.4, 9) * s, Vector((r.random() * 9, r.random() * 9, 3))
            from mathutils import noise
            for v in bm.verts:
                v.co *= size * (1 + .22 * noise.noise(v.co * 2.3 + off))
                v.co.y *= .85
            for f in bm.faces:
                f.smooth = True
            with self.at(x + math.cos(a) * q, base + r.uniform(2, 13) * s, z + math.sin(a) * q):
                self.add(bm, solid(rgb("#7da064") * r.choice((.84, .95, 1.06))))
            if bloom is not None:
                for _ in range(3):
                    b, e = r.uniform(0, TAU), r.uniform(.2, 1.3)
                    self.lathe(x + math.cos(a) * q + math.cos(b) * math.cos(e) * size, base + 8 * s + math.sin(e) * size * .8, z + math.sin(a) * q + math.sin(b) * math.cos(e) * size, [(0, -2), (2, 0), (0, 2)], solid(bloom), 7)

    def column(self, x, z, h, r=6.5, color=LIME, cap=GOLD):
        self.box(x, 0, z, r * 3, 5, r * 3, solid(SAND), 1.2)
        self.lathe(x, 5, z, [(r * 1.3, 0), (r * 1.3, 2.4), (r * 1.02, 4.4), (r * .9, h - 24), (r * 1.15, h - 22), (r * 1.15, h - 20), (r * .95, h - 19), (r * 1.7, h - 10)], solid(color), 22)
        self.lathe(x, h - 18, z, [(r * 1.2, 0), (r * 1.26, 1.4), (r * 1.2, 2.8)], solid(cap), 22, close=False)
        self.box(x, h - 6, z, r * 3.7, 6, r * 3.7, solid(SAND), 1.2)

    def arcade(self, x, z, n, span, h, turn, mat, rise=34, r=5.6, tint=LIME, stripe=None):
        """Columns that carry arches, in a row from left to right."""
        with self.at(x, 0, z, turn):
            for i in range(n + 1):
                self.column((i - n / 2) * span, 0, h, r, tint)
            for i in range(n):
                c = (i + .5 - n / 2) * span
                pts = [(p, q) for p, q in self.arch_shape(span - r * 2.2, rise * 1.05)]
                bm = bmesh.new()
                body = [(p, q) for p, q in pts[1:-1]]
                top, zs = rise + 16, 6
                full = [(span / 2, 0)] + pts[:1] + body + pts[-1:] + [(-span / 2, 0), (-span / 2, top), (span / 2, top)]
                for z0, front in ((zs, True), (-zs, False)):
                    for a, b in zip(pts, pts[1:]):
                        q = [(b[0], b[1]), (a[0], a[1]), (a[0], top), (b[0], top)]
                        if abs(a[0] - b[0]) > .01:
                            f = [bm.verts.new((p, y, z0)) for p, y in (q if front else reversed(q))]
                            bm.faces.new(f)
                    for s in (-1, 1):
                        q = [(s * pts[0][0], 0), (s * span / 2, 0), (s * span / 2, top), (s * pts[0][0], top)]
                        if (s > 0) != front:
                            q.reverse()
                        bm.faces.new([bm.verts.new((p, y, z0)) for p, y in q])
                for a, b in zip(pts, pts[1:]):
                    bm.faces.new([bm.verts.new(v) for v in ((a[0], a[1], -zs), (a[0], a[1], zs), (b[0], b[1], zs), (b[0], b[1], -zs))])
                with self.at(c, h, 0):
                    self.add(bm, mat)
                    if stripe is not None:  # wedge stones in two colours
                        ring = self.arch_shape(span - r * 2.2 + 10, rise * 1.05 + 5.5)
                        for k, (a, b, e, g) in enumerate(zip(pts, pts[1:], ring[1:], ring)):
                            if k % 2:
                                bm = bmesh.new()
                                bm.faces.new([bm.verts.new((p, y, zs + .5)) for p, y in (a, g, e, b)])
                                bm.normal_update()
                                if bm.faces[:][0].normal.z < 0:
                                    bmesh.ops.reverse_faces(bm, faces=bm.faces)
                                self.add(bm, solid(stripe))
            self.box(0, h + rise + 16, 0, n * span + 14, 6, 17, solid(LIME * .96), 1.4)

    def divan(self, x, z, w, turn=0, color=BRICK, seed=1):
        """A low bench along a wall with cushions behind."""
        r = random.Random(seed)
        with self.at(x, 0, z, turn):
            self.box(0, 0, 0, w, 9, 30, surface("shelfwood", image=planks(WOOD * .92)), .8, period=60)
            self.box(0, 9, 1, w - 2, 6, 28, solid(color), 2.4)
            n = max(2, round(w / 34))
            for i in range(n):
                c = [CREAM, GOLD, TEAL, color * 1.15, NAVY][(i * 2 + seed) % 5]
                with self.at(-w / 2 + w * (i + .5) / n, 15, -9, r.uniform(-.1, .1)):
                    self.box(0, 0, 0, w / n - 4, 17, 8, solid(np.clip(c, 0, 1)), 3.4)

    def chest(self, x, z, w=40, d=22, h=20, turn=0, color=WOOD):
        with self.at(x, 0, z, turn):
            wood = surface("shelfwood", image=planks(WOOD * .92))
            self.box(0, 0, 0, w, h * .68, d, wood, 1, period=60)
            self.box(0, h * .68, 0, w + 2, h * .32, d + 2, wood, 2.6, period=60)
            for k in (-.32, .32):
                self.box(w * k, 0, .4, 3, h * 1.02, d + 2.6, solid(GOLD * .85), .6)
            self.box(0, h * .5, d / 2 + 1, 6, 7, 2, solid(GOLD), .8)

    def rolls(self, x, y, z, n, r, long=26, turn=0, colors=(CREAM,), across=4):
        """A stack of rolled paper or cloth."""
        with self.at(x, y, z, turn):
            k, row, at = 0, 0, 0
            while k < n:
                width = across - row
                if width < 1:
                    break
                for i in range(min(width, n - k)):
                    with self.at((i - (width - 1) / 2) * r * 2.02, r + row * r * 1.75, 0):
                        bm = bmesh.new()
                        bmesh.ops.create_cone(bm, segments=12, radius1=r, radius2=r, depth=long, cap_ends=True)
                        for f in bm.faces:
                            f.smooth = len(f.verts) == 4
                        self.add(bm, solid(colors[k % len(colors)]))
                        bm = bmesh.new()
                        bmesh.ops.create_circle(bm, segments=10, radius=r * .45, cap_ends=True, matrix=Matrix.Translation((0, 0, long / 2 + .1)))
                        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                        if bm.faces[:][0].normal.z < 0:
                            bmesh.ops.reverse_faces(bm, faces=bm.faces)
                        self.add(bm, solid(DARK))
                    k += 1
                row += 1

    def basin(self, x, z, r, h, water=True, n=8):
        stone = solid(LIME)
        with self.at(0, 0, 0):
            self.lathe(x, 0, z, [(r + 5, 0), (r + 5, 4), (r, 6), (r, h - 3), (r + 3, h - 1.5), (r + 3, h), (r - 6, h), (r - 7, h - 5)], stone, n, close=False)
            if water:
                self.lathe(x, h - 5, z, [(r - 6.5, 0), (0, .01)], solid(rgb("#79c3c2")), n, close=False)

    def letter(self, text, x, y, z, size, mat, deep=1.6):
        """One raised letter on the back wall."""
        curve = bpy.data.curves.new("letter", "FONT")
        curve.body, curve.size, curve.extrude, curve.align_x, curve.align_y = text, size, deep / 2, "CENTER", "CENTER"
        curve.font = bpy.data.fonts.load(str(FONT), check_existing=True)
        ob = bpy.data.objects.new("letter", curve)
        bpy.context.collection.objects.link(ob)
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.01)
        with self.at(x, y, z):
            self.add(bm, mat, hide=((0, 0, -1),))

    # -- the shell that every room shares
    def shell(self, wall, floor, dado, left=(), right=(), back=(), period=54, back_wall=True, step=SAND):
        w, d = self.w, self.d
        self.box(0, -12, 0, w + 24, 12, d + 24, floor, period=period, hide=((0, -1, 0), (0, 0, -1), (1, 0, 0), (-1, 0, 0)))
        if back_wall:
            self.wall(0, -d / 2 - 6, w + 24, 0, wall, back, dado=dado, top=.8)
        self.wall(-w / 2 - 6, 0, d, math.pi / 2, wall, left, dado=dado)
        self.wall(w / 2 + 6, 0, d, -math.pi / 2, wall, right, dado=dado)
        # The front is a low rail, open in the middle, where one comes in and goes out.
        stone = solid(LIME * .97)
        for s in (-1, 1):
            long = (w + 24) / 2 - 43.5
            self.box(s * (43.5 + long / 2), 0, d / 2 + 6, long, 13.5, 11, stone)
            self.box(s * (43.5 + long / 2), 13.5, d / 2 + 6, long, 3.4, 14, solid(step))
            self.box(s * 36, 0, d / 2 + 6, 15, 27, 15, stone, 2)
            self.lathe(s * 36, 27, d / 2 + 6, [(8.6, 0), (8.6, 2), (6.4, 4), (7, 7), (5.4, 11), (2, 14), (0, 15)], solid(GOLD * .92), 16)
        self.rug(0, d / 2 + 2, 50, 26, solid(BRICK * .85))
        self.spots["door"] = [0, d / 2 - 14]


def window(c, w=34, h=62, sill=46):
    return (c, sill, w, h, "fine")


# ---------- the rooms ----------
def zell(name, a, b, c):
    return surface("zellij" + name, image=zellij(a, b, c))


def rugs(name, *colors, seed=1):
    return surface("rug" + name, image=carpet(*colors, seed=seed))


def floor_of(name, a, b):
    return surface("floor" + name, image=slabs(a, b))


def workshop():
    r = Room(400, 300, 142)
    r.shell(solid(rgb("#f3dfbf")), surface("floorwood", image=planks(rgb("#b98b62"))), zell("w", TEAL, CREAM, GOLD), left=[window(-60), window(50)], right=[window(-50)], back=[window(118, 40, 66)], period=90)
    r.shelf(-120, -140, 128, 108, seed=3, rows=4)
    r.shelf(22, -140, 96, 62, seed=8, rows=2)
    r.rolls(4, 66, -141, 6, 4.4, 17, 0, (CREAM, SAND, CREAM * .95), 4)
    r.jar(48, -141, .8, TEAL, 66)
    r.rug(-10, 30, 190, 120, rugs("w", rgb("#a8452f"), NAVY, GOLD, CREAM))
    r.desk(-30, 6, 62, 30)
    r.cushion(-30, 1.3, 36, 26, TEAL)
    r.rest(0, -92, 0, s=1.15)
    # A screw press for binding.
    with r.at(148, 0, -60, -math.pi / 2):
        wood = surface("shelfwood", image=planks(WOOD * .92))
        r.box(0, 0, 0, 62, 9, 34, wood, 1.4, period=60)
        for s in (-1, 1):
            r.box(s * 25, 9, 0, 7, 58, 9, wood, 1, period=60)
        r.box(0, 60, 0, 66, 10, 13, wood, 1.6, period=60)
        r.lathe(0, 32, 0, [(3.4, 0), (3.4, 46)], solid(DARK), 12)
        r.box(0, 78, 0, 46, 4, 4, wood, 1, .5, hide=())
        r.box(0, 26, 0, 40, 6, 26, wood, 1.2, period=60, hide=())
        for i, c in enumerate((BRICK, NAVY, SAGE)):
            r.box(0, 9 + i * 5.6, 0, 30, 5.3, 21, solid(c), .8)
    # Sheets hung up to dry.
    for s in (-1, 1):
        r.box(-150 + s * 34, 0, 72, 3, 66, 3, solid(WOOD * .8), .6)
        r.box(-150 + s * 34, 0, 72, 5, 3, 26, solid(WOOD * .8), .6)
    r.box(-150, 64, 72, 72, 2, 2, solid(DARK), hide=())
    for i, c in enumerate((CREAM, LIME, rgb("#e8cfa4"), LIME)):
        r.box(-176 + i * 17, 34, 72, 14, 31, .6, solid(c), 0, .06 * (i % 2), hide=())
    r.desk(120, 60, 54, 28, -math.pi / 2, 24, papers=False)
    for i, (x, c) in enumerate(((104, NAVY), (117, BRICK), (130, GOLD), (142, SAGE))):
        r.lathe(120 + (i % 2 - .5) * 10, 24, 42 + i * 12, [(4, 0), (5.4, 2), (5, 7), (3.6, 9), (3.8, 11), (2.8, 11), (2.6, 9.5)], solid(c), 14)
    r.chest(150, 122, 44, 24, 22, -math.pi / 2)
    r.lamp(-84, -96, 46, .9)
    r.bracket(-194, 78, -4, (1, 0, 0))
    r.lamp(64, 74, 40, .6)
    r.spots["desk"] = [0, -92]
    return r


def hadith():
    r = Room(470, 350, 168)
    r.shell(solid(rgb("#f6e8cd")), floor_of("h", rgb("#efe0c4"), NAVY), zell("h", NAVY, CREAM, GOLD), left=[window(-70, 36, 74), window(70, 36, 74)], right=[window(-70, 36, 74), window(70, 36, 74)])
    for i, x in enumerate((-172, 172)):
        r.shelf(x, -165, 112, 132, seed=11 + i, rows=5)
    r.shelf(-66, -165, 74, 74, seed=14, rows=3)
    r.shelf(66, -165, 74, 74, seed=15, rows=3)
    r.arch(0, 0, -174, 78, 134, 2, solid(NAVY))
    r.arch(0, 0, -172, 68, 124, 1.2, solid(GOLD * .95))
    r.arch(0, 0, -171, 62, 118, 1, zell("h", NAVY, CREAM, GOLD))
    r.arcade(0, -96, 4, 104, 88, 0, solid(rgb("#f8ecd4")), 36, 5.4, LIME, BRICK) if False else None
    r.rug(0, 24, 260, 168, rugs("h", rgb("#2f5377"), rgb("#8f3a2c"), GOLD, CREAM, seed=2))
    # The seat of the teacher, raised, with a book before it. Nobody sits here.
    r.box(0, 0, -132, 64, 9, 44, surface("shelfwood", image=planks(WOOD * .92)), 1.4, period=60)
    r.box(0, 9, -138, 54, 5, 28, solid(BRICK), 2.2)
    r.box(0, 14, -150, 52, 20, 7, solid(GOLD * .95), 3)
    r.rest(0, -96, 0, s=1.1)
    for k in range(7):
        a = math.pi * (k + .5) / 7
        x, z = math.cos(a) * 104, -58 + math.sin(a) * 92
        r.cushion(x, 1.3, z, 25, (TEAL, BRICK, GOLD)[k % 3], -a + math.pi / 2)
        if k % 2 == 0:
            r.rest(math.cos(a) * 76, -58 + math.sin(a) * 66, math.pi / 2 - a, book=k != 2, y=1.3, s=.62)
    for s in (-1, 1):
        r.column(s * 206, 112, 118, 6.4)
        r.lamp(s * 206, -96, 54, 1.0)
        r.chest(s * 206, 40, 40, 22, 20, -s * math.pi / 2)
        r.plant(s * 158, 146, 1.0, 5 + s, TEAL)
    r.bracket(-229, 92, 0, (1, 0, 0))
    r.bracket(229, 92, 0, (-1, 0, 0))
    r.spots["desk"] = [0, -96]
    return r


def fiqh():
    r = Room(460, 330, 158)
    r.shell(solid(rgb("#f1e6cb")), floor_of("f", rgb("#ece2c8"), rgb("#5a8a70")), zell("f", rgb("#4f8a6b"), CREAM, GOLD), left=[window(-56, 36, 70), window(66, 36, 70)], right=[window(-56, 36, 70), window(66, 36, 70)])
    # Four alcoves of books side by side.
    for i, c in enumerate((rgb("#4f8a6b"), NAVY, BRICK, GOLD)):
        x = -168 + i * 112
        r.arch(x, 0, -165.4, 92, 128, 1.6, solid(LIME))
        r.arch(x, 0, -164, 84, 120, 1, solid(c * .9))
        r.shelf(x, -154, 72, 86, seed=21 + i, rows=4)
    r.rug(0, 26, 250, 150, rugs("f", rgb("#3f6f58"), rgb("#7a2f28"), GOLD, CREAM, seed=3))
    r.rest(0, -88, 0, s=1.15)
    r.cushion(0, 0, -122, 30, GOLD)
    for s in (-1, 1):
        for z in (0, 58):
            r.desk(s * 72, z, 52, 22, 0, 15)
            r.cushion(s * 72, 1.3, z + 25, 23, (TEAL, BRICK)[z > 0])
        r.plant(s * 200, 134, 1.1, 9 + s, BRICK, tall=True)
        r.lamp(s * 128, -96, 50, .9)
    # A pair of scales on its table.
    r.box(196, 0, -40, 34, 20, 56, surface("shelfwood", image=planks(WOOD * .92)), 1.4, period=60)
    brass = solid(GOLD)
    r.lathe(196, 20, -40, [(7, 0), (7, 2), (1.6, 4), (1.3, 32), (2.4, 34), (0, 37)], brass, 14)
    r.box(196, 51, -40, 2, 2, 42, brass, .4, hide=())
    for s in (-1, 1):
        r.box(196, 30, -40 + s * 20, .5, 21, .5, brass, hide=())
        r.lathe(196, 28, -40 + s * 20, [(3, 0), (8, 2), (9, 4.4), (8, 4.4), (0, 2)], brass, 16)
    r.chest(-200, -40, 44, 24, 22, math.pi / 2)
    r.bracket(-224, 88, 4, (1, 0, 0))
    r.bracket(224, 88, 4, (-1, 0, 0))
    r.spots["desk"] = [0, -88]
    return r


def spring():
    r = Room(380, 290, 138)
    r.shell(solid(rgb("#e7f0ea")), floor_of("s", rgb("#e6ebe2"), TEAL), zell("s", TEAL, LIME, NAVY), left=[window(-40), window(56)], right=[window(-40), window(56)], back=[(-112, 52, 40, 58, "fine"), (112, 52, 40, 58, "fine")])
    # A long trough under a tiled arch with spouts.
    r.arch(0, 0, -145, 150, 122, 3, solid(LIME))
    r.arch(0, 0, -142, 138, 112, 1.4, zell("s", TEAL, LIME, NAVY))
    stone, water = solid(LIME), solid(rgb("#79c3c2"))
    r.box(0, 0, -122, 170, 13, 6, stone, 1.6)
    for s in (-1, 1):
        r.box(s * 84, 0, -132, 6, 13, 24, stone, 1.6)
    r.box(0, 0, -134, 164, 9, 22, water)
    for i in range(5):
        x = -56 + i * 28
        r.lathe(x, 38, -139, [(3, 0), (4.4, 2), (4.4, 6), (3, 8), (0, 8)], solid(GOLD), 12)
        r.box(x, 36, -132, 2.4, 2.4, 13, solid(GOLD), .8, hide=())
        r.box(x, 9, -126.5, 1.5, 27, 1.5, solid(rgb("#d9f3f1")))
        r.box(x, 0, -98, 17, 11, 17, stone, 2)
    r.basin(0, 18, 46, 17)
    r.lathe(0, 12, 18, [(6, 0), (4, 12), (4, 18), (16, 24), (17, 27), (0, 25.5)], stone, 16)
    r.lathe(0, 38.6, 18, [(15, 0), (0, .01)], water, 16, close=False)
    for s in (-1, 1):
        r.divan(s * 172, 18, 110, -s * math.pi / 2, TEAL, 3)
        r.jar(s * 166, -98, 1.15, (BRICK, NAVY)[s > 0])
        r.jar(s * 146, -110, .8, SAND)
        r.plant(s * 160, 116, 1.0, 13 + s, SAND, bloom=rgb("#f0c6cb"))
    r.box(126, 0, -84, 4, 52, 4, solid(WOOD), 1)
    r.box(126, 46, -84, 40, 3, 3, solid(WOOD), 1, hide=())
    for i, c in enumerate((CREAM, TEAL, CREAM)):
        r.box(113 + i * 13, 22, -83, 11, 26, 2.4, solid(c), .8, hide=())
    r.lamp(-100, 100, 44, .8)
    r.rest(66, 86, -.5, s=1.05)
    r.spots["desk"] = [66, 86]
    return r


def usul():
    r = Room(480, 330, 160)
    r.shell(solid(rgb("#f6e6d2")), floor_of("u", rgb("#f0e0c6"), BRICK), zell("u", BRICK, CREAM, NAVY), left=[window(0, 40, 74)], right=[window(0, 40, 74)], back=[window(-168, 38, 74), window(-84, 38, 74), window(0, 38, 74), window(84, 38, 74), window(168, 38, 74)])
    for z in (-84,):
        r.arcade(0, z, 5, 92, 78, 0, solid(rgb("#f8ecd9")), 34, 5, LIME, BRICK)
    r.rug(0, 38, 270, 138, rugs("u", rgb("#8d3b2b"), rgb("#2d4c70"), GOLD, CREAM, seed=4))
    r.rest(0, -40, 0, y=0, s=1.15)
    for i in range(5):
        r.cushion(-100 + i * 50, 1.3, 62, 26, (NAVY, GOLD, TEAL, GOLD, NAVY)[i])
        r.rest(-100 + i * 50, 34, 0, book=i % 2 == 0, y=1.3, s=.62)
    # A board on an easel, with a tree of branches drawn on it.
    with r.at(-196, 0, 32, .7):
        for s in (-1, 1):
            r.box(s * 21, 0, 0, 3, 72, 3, solid(WOOD), .8)
        r.box(0, 26, 1, 52, 42, 3, solid(rgb("#33493f")), .8)
        chalk = solid(CREAM)
        for x, y, w, h in ((0, 60, 14, 5), (-13, 47, 11, 4), (13, 47, 11, 4), (-18, 34, 8, 4), (-8, 34, 8, 4), (8, 34, 8, 4), (18, 34, 8, 4)):
            r.box(x, y, 2.7, w, h, .5, chalk)
        for x, y, w, h in ((0, 55, 26, .8), (-13, 51, .8, 4), (13, 51, .8, 4), (0, 55, .8, 5), (-13, 42, 10, .8), (13, 42, 10, .8), (-18, 38, .8, 4), (-8, 38, .8, 4), (8, 38, .8, 4), (18, 38, .8, 4), (-13, 42, .8, 5), (13, 42, .8, 5)):
            r.box(x, y, 2.7, w, h, .4, chalk)
    r.shelf(222, 40, 96, 92, -math.pi / 2, 4, seed=33)
    r.divan(-222, -40, 78, math.pi / 2, BRICK, 2) if False else None
    for s in (-1, 1):
        r.lamp(s * 150, -40, 48, .9)
        r.plant(s * 206, 132, 1.1, 17 + s, TEAL, tall=True)
    r.spots["desk"] = [0, -40]
    return r


def quran():
    r = Room(430, 330, 164)
    r.shell(solid(rgb("#f3ecdb")), floor_of("q", rgb("#eee6d2"), TEAL), zell("q", TEAL, CREAM, GOLD), left=[window(-70, 34, 76), window(10, 34, 76), window(90, 34, 76)], right=[window(-70, 34, 76), window(10, 34, 76), window(90, 34, 76)])
    r.arch(0, 0, -165, 128, 146, 2.4, solid(TEAL))
    r.arch(0, 0, -163, 118, 136, 1.2, solid(GOLD))
    r.arch(0, 0, -162, 112, 131, 1, solid(LIME))
    for j in range(3):
        for x in (-34, 0, 34):
            r.arch(x, 42 + j * 28, -161, 26, 24, .8, solid(TEAL * .8))
            r.box(x, 42 + j * 28, -155, 28, 2, 13, solid(WOOD), .6)
            if (j + x) % 3 != 1:
                r.books(x, 44 + j * 28, -154, 22, 13, 11, random.Random(j * 7 + x), True)
    for i, x in enumerate((-146, 146)):
        r.shelf(x, -155, 108, 118, seed=41 + i, rows=4)
    r.rug(0, 24, 300, 190, rugs("q", rgb("#1f6d6a"), rgb("#24436a"), GOLD, CREAM, seed=5))
    r.rest(0, -106, 0, s=1.25)
    for row in range(2):
        for i in range(4):
            x, z = -105 + i * 70, -26 + row * 62
            r.rest(x, z, 0, book=False, y=1.3, s=.78)
            r.box(x, 14.5, z, 11, 3.4, 9, solid((BRICK, NAVY, SAGE, GOLD * .9)[(i + row) % 4]), .7)
            r.cushion(x, 1.3, z + 24, 22, (GOLD, CREAM * .95)[(i + row) % 2])
    for s in (-1, 1):
        r.lamp(s * 84, -120, 58, 1.0)
        r.bracket(s * 209, 96, -30, (-s, 0, 0))
        r.bracket(s * 209, 96, 50, (-s, 0, 0))
        r.jar(s * 194, 140, 1.1, NAVY)
    r.spots["desk"] = [0, -106]
    return r


def aqida():
    r = Room(400, 340, 160)
    wall = solid(rgb("#efe5cf"))
    r.shell(wall, floor_of("a", rgb("#ece1c9"), GOLD * .85), zell("a", NAVY, LIME, GOLD), left=[window(20, 38, 74)], right=[window(20, 38, 74)])
    # The corners are cut, so the room has eight sides.
    for s in (-1, 1):
        with r.at(s * 160, 0, -130, -s * math.pi / 4):
            r.box(0, 0, -8, 142, 160, 10, wall, hide=((0, -1, 0), (0, 1, 0), (0, 0, -1), (1, 0, 0), (-1, 0, 0)))
            r.box(0, 0, -2, 142, 40, 1.8, zell("a", NAVY, LIME, GOLD), period=26, hide=((0, -1, 0), (0, 0, -1)))
            r.box(0, 40, -2, 142, 3, 3.4, solid(GOLD * .95), .8)
            r.arch(0, 0, -2.4, 64, 122, 3, solid(NAVY))
            r.arch(0, 0, .8, 56, 114, .8, solid(DARK * .9))
            r.shelf(0, 8, 50, 88, 0, 4, 15, 51 + s)
            r.box(0, 160, -6, 144, 8.6, 18, solid(LIME * .96))
    r.arch(0, 0, -170, 92, 138, 2.4, solid(GOLD * .95))
    r.arch(0, 0, -168, 82, 128, 1.4, solid(NAVY))
    for i in range(26):
        a, q = i * 2.4, 5.6 * math.sqrt(i + .5)
        if abs(math.cos(a) * q) < 32:
            r.lathe(math.cos(a) * q, 74 + math.sin(a) * q * 1.15, -166.4, [(2.2, 0), (0, .8)], solid(GOLD), 4) if False else r.box(math.cos(a) * q, 70 + math.sin(a) * q * 1.15, -166, 3.4, 3.4, .8, solid(GOLD), 0, 0)
    r.box(0, -.0, 22, 210, .7, 210, surface("medallion", image=medallion(rgb("#efe4cd"), NAVY, BRICK, GOLD)), planar=(210, 210))
    # A circle of seats round a lamp.
    for k in range(8):
        a = TAU * (k + .5) / 8
        r.cushion(math.cos(a) * 88, .7, 22 + math.sin(a) * 88, 27, (NAVY, GOLD, BRICK, TEAL)[k % 4], -a, .34, True)
    r.lathe(0, .7, 22, [(20, 0), (20, 4), (15, 6), (14, 12), (18, 15), (18, 17), (0, 17)], solid(LIME), 8)
    r.flame(0, 17.7, 22, 1.3)
    r.rest(0, -108, 0, s=1.2)
    for s in (-1, 1):
        r.lamp(s * 62, -134, 58, .8)
        r.plant(s * 172, 142, 1.05, 23 + s, NAVY)
        r.chest(s * 176, 60, 40, 22, 20, -s * math.pi / 2)
    r.spots["desk"] = [0, -108]
    return r


def akhlaq():
    r = Room(440, 320, 140)
    r.shell(solid(rgb("#f5e3cf")), floor_of("k", rgb("#ecdcc0"), rgb("#6f9a78")), zell("k", rgb("#6f9a78"), CREAM, BRICK), left=[window(-60, 40, 70, 30), window(50, 40, 70, 30)], right=[window(-60, 40, 70, 30), window(50, 40, 70, 30)], back=[(-150, 0, 74, 116, None), (-50, 0, 74, 116, None), (50, 0, 74, 116, None), (150, 0, 74, 116, None)])
    # Beyond the arches lies a garden in the sun.
    r.box(0, -12, -212, 462, 11, 90, solid(rgb("#9cc07c")), hide=((0, -1, 0), (0, 0, -1)))
    r.box(0, -12, -258, 462, 104, 4, surface("sky", rgb("#a9d2e4"), glow=.95), hide=((0, 0, -1),))
    for i in range(9):
        r.plant(-200 + i * 50, -204 - (i % 2) * 20, 1.25 + .3 * (i % 3), 60 + i, SAND, tall=i % 2 == 0, bloom=(rgb("#f0c6cb"), GOLD, None)[i % 3], y=-13)
    # A narrow channel of water runs to a round pool.
    stone, water = solid(LIME), solid(rgb("#79c3c2"))
    r.basin(0, 24, 40, 14, n=16)
    r.lathe(0, 9, 24, [(5, 0), (3, 12), (12, 18), (13, 20.4), (0, 19)], stone, 14)
    r.box(0, 0, -84, 18, 1.4, 146, water)
    for s in (-1, 1):
        r.box(s * 11, 0, -84, 4, 4, 146, stone, 1)
        r.divan(s * 200, 10, 130, -s * math.pi / 2, (BRICK, rgb("#6f9a78"))[s > 0], 5 + s)
        r.rug(s * 112, 26, 92, 138, rugs("k", rgb("#54805f"), rgb("#a8503a"), GOLD, CREAM, seed=6), 0)
        r.plant(s * 190, -108, 1.3, 71 + s, BRICK, tall=True, bloom=rgb("#f2a65a"))
        r.plant(s * 196, 130, 1.2, 75 + s, TEAL, bloom=rgb("#f0c6cb"))
        r.plant(s * 62, -132, .95, 77 + s, SAND, bloom=rgb("#e58f7d"))
        r.cushion(s * 112, 1.3, 58, 26, GOLD)
    r.desk(-112, 20, 52, 24)
    r.rest(112, 14, 0, y=1.3, s=1.15)
    r.lamp(150, 86, 42, .6)
    r.spots["desk"] = [112, 14]
    return r


def lugha():
    r = Room(400, 300, 170)
    r.shell(solid(rgb("#f4e4c4")), floor_of("l", rgb("#eedfc0"), BRICK), zell("l", BRICK, CREAM, TEAL), left=[window(-30, 34, 70), window(70, 34, 70)], right=[window(-30, 34, 70), window(70, 34, 70)])
    for i, x in enumerate((-138, -46, 46, 138)):
        r.shelf(x, -141, 88, 104, seed=81 + i, rows=4)
    # Letters of the alphabet along the wall above the shelves.
    tiles, gold = solid(NAVY * .95), solid(GOLD)
    for i, c in enumerate("ا ب ج د ه و ز ح ط ي".split()):
        x = 171 - i * 38
        r.box(x, 118, -149, 32, 36, 2.4, tiles, 1.2)
        r.letter(c, x, 137, -147.2, 31, gold)
    r.rug(0, 26, 230, 142, rugs("l", rgb("#a5522f"), TEAL, GOLD, CREAM, seed=7))
    r.desk(0, 10, 92, 34, 0, 18)
    for i, x in enumerate((-28, 30)):
        r.cushion(x, 1.3, 44, 25, (TEAL, NAVY)[i])
    r.box(30, 18, 8, 17, 2.4, 13, solid(BRICK), .6, .2)
    r.rest(0, -88, 0, s=1.15)
    # A ladder leans on the shelves.
    for s in (-1, 1):
        with r.at(96 + s * 9, 0, -112):
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1)
            bmesh.ops.scale(bm, vec=(2.6, 112, 2.6), verts=bm.verts)
            bmesh.ops.rotate(bm, matrix=Matrix.Rotation(-.17, 3, "X"), verts=bm.verts)
            bmesh.ops.translate(bm, vec=(0, 55, 0), verts=bm.verts)
            r.add(bm, solid(WOOD * 1.05))
    for k in range(8):
        r.box(96, 10 + k * 12.4, -102.6 - k * 2.12, 18, 2, 2, solid(WOOD * 1.05), .4, hide=())
    r.rolls(-150, 0, 86, 9, 5.2, 34, math.pi / 2, (CREAM, SAND, LIME * .95), 4)
    r.chest(160, 90, 44, 24, 22, -math.pi / 2)
    r.lamp(-92, -92, 50, .9)
    r.lamp(142, -60, 46, .8)
    r.plant(-168, 124, 1.0, 85, TEAL)
    r.bracket(-194, 92, 20, (1, 0, 0))
    r.bracket(194, 92, 20, (-1, 0, 0))
    r.spots["desk"] = [0, -88]
    return r


def seerah():
    r = Room(440, 320, 148)
    r.shell(solid(rgb("#eed6ac")), surface("floorsand", image=slabs(rgb("#e0c597"), rgb("#b98a5c"))), zell("e", BRICK, SAND, TEAL), left=[window(-50, 36, 66), window(60, 36, 66)], right=[window(-50, 36, 66), window(60, 36, 66)], back=[(0, 40, 60, 74, "wide")])
    r.shelf(-134, -150, 116, 100, seed=91, rows=4)
    r.shelf(134, -150, 116, 100, seed=92, rows=4)
    # A table with a model of the land: dunes, wells and a road marked by stones.
    wood = surface("shelfwood", image=planks(WOOD * .92))
    r.box(0, 0, 18, 172, 20, 96, wood, 1.6, period=60)
    from mathutils import noise
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=60, y_segments=34, size=1)
    for v in bm.verts:
        x, z = v.co.x * 82, -v.co.y * 44
        edge_ = min(1, (82 - abs(x)) / 14) * min(1, (44 - abs(z)) / 14)
        hill = max(0, noise.noise(Vector((x * .035, z * .05, 4))) + .12)
        v.co = Vector((x, 1 + edge_ * (hill * 21 + 1.4 * math.sin(x * .3 + z * .12)), z))
    for f in bm.faces:
        f.smooth = True
        if f.normal.y < 0:
            f.normal_flip()
    with r.at(0, 20, 18):
        r.add(bm, solid(rgb("#e6c58c")))
    for s in (-1, 1):
        r.box(0, 18, 18 + s * 46, 172, 6, 4, wood, 1)
        r.box(s * 84, 18, 18, 4, 6, 96, wood, 1)
    for i in range(15):
        t = i / 14
        x, z = -70 + 140 * t, 18 + 26 * math.sin(t * 5.2) * (1 - .4 * t)
        hill = max(0, noise.noise(Vector((x * .035, (z - 18) * .05, 4))) + .12)
        r.lathe(x, 21 + hill * 21, z, [(1.9, 0), (1.5, 2), (0, 2.6)], solid(BRICK if i % 4 == 0 else CREAM), 8)
    # Saddle-bags, water-skins, ropes and rolled tents.
    r.rolls(-178, 0, 96, 6, 9, 62, 0, (BRICK, CREAM * .9, NAVY), 3)
    for i, (x, z, c) in enumerate(((168, -78, BRICK), (190, -52, SAND), (172, -30, TEAL))):
        r.cushion(x, 0, z, 34, c, .3 * i, .62)
    r.jar(-186, -96, 1.3, BRICK)
    r.jar(-164, -84, .95, SAND)
    r.chest(182, 58, 48, 26, 24, -math.pi / 2)
    r.lathe(176, 0, 106, [(15, 0), (17, 3), (15, 6), (17, 9), (15, 12), (8, 13), (7, 4)], solid(SAND * .92), 20, close=False)
    r.rug(0, 110, 150, 58, rugs("e", rgb("#9c3f2c"), rgb("#33506f"), GOLD, CREAM, seed=8))
    r.rest(0, -84, 0, s=1.15)
    r.lamp(-72, -92, 48, .9)
    r.lamp(72, -92, 48, .9)
    r.spots["desk"] = [0, -84]
    return r


def souq():
    r = Room(460, 300, 142)
    r.shell(solid(rgb("#f1ddb8")), surface("floorsand", image=slabs(rgb("#e0c597"), rgb("#b98a5c"))), zell("o", NAVY, CREAM, BRICK), left=[window(0, 38, 66)], right=[window(0, 38, 66)])
    wood = surface("shelfwood", image=planks(WOOD * .92))
    cloth = [(BRICK, CREAM), (NAVY, CREAM), (rgb("#4f8a6b"), CREAM), (GOLD, CREAM)]
    for i in range(4):
        x = -168 + i * 112
        r.box(x, 0, -112, 92, 22, 28, wood, 1.4, period=60)
        for s in (-1, 1):
            r.box(x + s * 45, 0, -98, 3.4, 92, 3.4, solid(WOOD * .75), .8)
        for k in range(8):  # a striped awning
            bm = bmesh.new()
            a, b = x - 49 + k * 12.25, x - 49 + (k + 1) * 12.25
            q = [bm.verts.new(v) for v in ((a, 88, -84), (b, 88, -84), (b, 112, -146), (a, 112, -146))]
            bm.faces.new(q)
            q = [bm.verts.new(v) for v in ((a, 79, -83.8), (b, 79, -83.8), (b, 88, -84), (a, 88, -84))]
            bm.faces.new(q)
            r.add(bm, solid(cloth[i][k % 2]))
    rnd = random.Random(4)
    r.shelf(-168, -139, 88, 70, seed=95, rows=3)
    r.rolls(-190, 22, -110, 7, 4, 20, 0, (CREAM, SAND, LIME * .95), 4)
    r.books(-148, 22, -110, 36, 24, 15, rnd)
    r.shelf(-56, -139, 88, 70, seed=96, rows=3, full=False)
    for j in range(3):
        for k in range(6):
            r.lathe(-88 + k * 13, 3 + j * 22.3, -138, [(3.4, 0), (4.6, 3), (3.8, 8), (2.2, 10), (2.8, 12), (0, 12)], solid((NAVY, BRICK, GOLD, SAGE, PLUM, TEAL)[(k + j * 2) % 6]), 10)
    for k in range(5):
        r.jar(-88 + k * 16, -110, .62, (TEAL, BRICK, NAVY, GOLD, SAGE)[k], 22)
    r.shelf(56, -139, 88, 70, seed=97, rows=3, full=False)
    for j in range(3):
        r.rolls(56, 3 + j * 22.3, -138, 9, 4.6, 15, 0, ((BRICK, NAVY, GOLD), (TEAL, CREAM, PLUM), (SAGE, GOLD, BRICK))[j], 8)
    for k in range(4):
        r.box(28 + k * 18, 22, -110, 15, 5 + 3 * (k % 3), 20, solid((WOOD, BRICK, DARK, WOOD * 1.1)[k]), 1)
    r.shelf(168, -139, 88, 70, seed=98, rows=3, full=False)
    for j in range(3):
        for k in range(4):
            r.flame(138 + k * 20, 3 + j * 22.3, -138, .0)
    for k in range(3):
        r.lathe(142 + k * 26, 22, -110, [(9, 0), (10, 5), (6, 12), (0, 14)], solid((GOLD, BRICK, SAND)[k]), 14)
    r.rug(0, 24, 220, 120, rugs("o", rgb("#9c3f2c"), rgb("#33506f"), GOLD, CREAM, seed=9))
    r.rest(0, -30, 0, y=0, s=1.15)
    for s in (-1, 1):
        r.divan(s * 210, 60, 96, -s * math.pi / 2, (TEAL, BRICK)[s > 0], 7)
        r.rolls(s * 128, 0, 96, 6, 7, 44, .4 * s, (BRICK, GOLD, TEAL), 3)
        r.lamp(s * 112, -66, 46, .8)
    r.spots["desk"] = [0, -30]
    return r


def dhikr():
    r = Room(420, 300, 144)
    r.shell(solid(rgb("#eef0e4")), floor_of("d", rgb("#e9e6d6"), rgb("#6aa9a4")), zell("d", rgb("#5b9f9a"), LIME, GOLD), left=[window(-20, 38, 68)], right=[window(-20, 38, 68)], back=[(-140, 0, 76, 118, None), (-47, 0, 76, 118, None), (47, 0, 76, 118, None), (140, 0, 76, 118, None)])
    # The arches look out over the sea.
    r.box(0, -12, -196, 442, 10, 60, solid(rgb("#ead9b4")), hide=((0, -1, 0), (0, 0, -1)))
    x, y = grid(64, 256)
    t = (1 - y)[..., None]
    sea = np.where(t < .5, rgb("#4f9fae") * (1 - t / .5) + rgb("#9fd3d3") * (t / .5), rgb("#d9ecec") * (1 - (t - .5) / .5) + rgb("#8fc4de") * ((t - .5) / .5))
    view = surface("sea", image=sea, glow=1.0)
    r.box(0, -14, -228, 442, 106, 4, view, planar=None, period=None, hide=((0, 0, -1),))
    for f in r.parts[-1].data.uv_layers["pattern"].data:
        pass
    layer, mesh = r.parts[-1].data.uv_layers["pattern"].data, r.parts[-1].data
    for loop in mesh.loops:
        layer[loop.index].uv = (.5, (mesh.vertices[loop.vertex_index].co.z / S + 14) / 106)
    r.rug(0, 22, 270, 160, rugs("d", rgb("#3b7f88"), rgb("#5d7f5a"), GOLD, LIME, seed=10))
    r.rest(0, -72, 0, s=1.15)
    for i in range(5):
        a = math.pi * (i + .5) / 5
        r.cushion(math.cos(a) * 96, 1.3, -8 + math.sin(a) * 70, 27, (TEAL, GOLD, LIME * .95, GOLD, TEAL)[i], 0, .34, True)
    # Strings of beads hang from pegs at both sides.
    for s in (-1, 1):
        for z in (54, 84, 114):
            r.box(s * 205, 88, z, 8, 3, 3, solid(WOOD), .8, hide=())
            for k in range(24):
                b = (k + .5) / 24 * TAU
                r.lathe(s * 201, 68 + math.cos(b) * 21, z + math.sin(b) * 9, [(0, -1.8), (1.3, -1.2), (1.8, 0), (1.3, 1.2), (0, 1.8)], solid((TEAL, BRICK, GOLD)[(z // 30) % 3]), 8)
        r.lamp(s * 176, -112, 46, .7)
        r.plant(s * 182, 126, 1.05, 101 + s, SAND, bloom=rgb("#f0c6cb"))
        r.plant(s * 94, -126, .9, 103 + s, TEAL)
    r.spots["desk"] = [0, -72]
    return r


def home():
    r = Room(310, 240, 118)
    r.shell(solid(rgb("#f6e6cd")), surface("floorwood", image=planks(rgb("#b98b62"))), zell("m", TEAL, CREAM, BRICK), left=[window(-10, 32, 50, 44)], right=[window(-30, 32, 50, 44)], back=[window(-20, 40, 50, 46)], period=80)
    r.rug(0, 26, 170, 106, rugs("m", rgb("#a34a33"), rgb("#3c6a68"), GOLD, CREAM, seed=11))
    r.divan(-136, 20, 100, math.pi / 2, TEAL, 4)
    r.divan(-86, -103, 70, 0, BRICK, 6)
    r.shelf(94, -111, 88, 78, seed=105, rows=3)
    r.box(-8, 0, 22, 44, 11, 30, surface("shelfwood", image=planks(WOOD * .92)), 1.2, period=60)
    r.lathe(-14, 11, 20, [(9, 0), (10, 1.4), (0, 1)], solid(GOLD), 18)
    r.jar(-14, 20, .42, NAVY, 12)
    for a in (0, 2.1, 4.2):
        r.lathe(6 + math.cos(a) * 4, 11, 24 + math.sin(a) * 4, [(1.6, 0), (2.3, 3), (0, 3)], solid(CREAM), 10)
    r.cushion(-8, 1.3, 58, 25, GOLD)
    r.cushion(40, 1.3, 22, 25, TEAL, .2)
    # A folded bed, a chest and jars for the house.
    for i, c in enumerate((CREAM, BRICK, LIME, TEAL)):
        r.box(134, 5 * i, 66, 34, 5, 58, solid(c), 2)
    r.box(134, 20, 46, 28, 8, 14, solid(LIME), 3.4)
    r.chest(132, -28, 42, 24, 22, -math.pi / 2)
    r.jar(136, -72, 1.05, BRICK)
    r.plant(-134, 98, .95, 107, BRICK)
    r.lamp(-52, -72, 42, .8)
    r.bracket(149, 74, 18, (-1, 0, 0), .8)
    r.rest(34, -72, 0, s=1.0)
    r.spots["desk"] = [34, -72]
    return r


ROOMS = {f.__name__: f for f in (workshop, hadith, fiqh, spring, usul, quran, aqida, akhlaq, lugha, seerah, souq, dhikr, home)}


# ---------- light, bake and write ----------
def light(room):
    scene = bpy.context.scene
    world = scene.world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (.86, .90, 1.0, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = .62
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.color, sun.angle = 4.6, (1, .86, .66), .02
    ob = bpy.data.objects.new("sun", sun)
    # From the west and a little from the south, low enough to come through the windows.
    way = Vector((.80, .20, -.62))
    ob.rotation_euler = way.to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(ob)
    for x, y, z, power in room.lamps:
        if not power:
            continue
        lamp = bpy.data.lights.new("lamp", "POINT")
        lamp.energy, lamp.color, lamp.shadow_soft_size = 1.9 * power, (1, .66, .34), .05
        ob = bpy.data.objects.new("lamp", lamp)
        ob.location = (x * S, -z * S, y * S)
        bpy.context.collection.objects.link(ob)


def smooth_picture(image):
    """Takes the grain out of the baked light."""
    scene = bpy.context.scene
    scene.use_nodes = True
    tree = scene.node_tree
    tree.nodes.clear()
    src, clean, out = tree.nodes.new("CompositorNodeImage"), tree.nodes.new("CompositorNodeDenoise"), tree.nodes.new("CompositorNodeComposite")
    src.image = image
    tree.links.new(src.outputs[0], clean.inputs[0])
    tree.links.new(clean.outputs[0], out.inputs[0])
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format, scene.render.image_settings.color_depth = "OPEN_EXR", "32"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    path = str(Path(tempfile.gettempdir()) / f"midad-room-{bpy.context.scene['room']}.exr")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    done = bpy.data.images.load(path)
    px = np.empty(SIZE * SIZE * 4, np.float32)
    done.pixels.foreach_get(px)
    Path(path).unlink()
    return px.reshape(SIZE, SIZE, 4)


def bake(name):
    began = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene["room"] = name
    materials.clear()
    room = ROOMS[name]()
    light(room)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in room.parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = room.parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    mesh = ob.data
    ob.data.uv_layers.new(name="bake")
    mesh.uv_layers.active = mesh.uv_layers["bake"]
    mesh.uv_layers["bake"].active_render = False
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=.004, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")
    image = bpy.data.images.new("baked", SIZE, SIZE, float_buffer=True)
    for m in mesh.materials:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        m.node_tree.nodes.active = node
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    if GPU:
        scene.cycles.device = "GPU"
    scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces, scene.cycles.diffuse_bounces = SAMPLES, False, 6, 5
    scene.view_settings.view_transform = "Standard"
    print(f"built in {time.time() - began:.0f} s", flush=True)
    bpy.ops.object.bake(type="COMBINED", margin=8, margin_type="EXTEND", use_clear=True)
    px = smooth_picture(image)[..., :3]
    # A soft shoulder, so that sunlit patches keep their colour.
    lin = 1 - np.exp(-np.maximum(px, 0) * 1.45)
    out = np.where(lin <= .0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - .055)
    grey = (out @ np.array([.3, .59, .11]))[..., None]
    out = np.clip(grey + (out - grey) * 1.08, 0, 1)
    final = bpy.data.images.new("final", SIZE, SIZE)
    final.pixels.foreach_set(np.concatenate([out, np.ones((SIZE, SIZE, 1))], 2).astype(np.float32).ravel())
    final.file_format, final.filepath_raw = "WEBP", str(OUT / f"{name}.webp")
    final.save(quality=86)
    # The shape: one entry for each corner that differs, then the triangles.
    uv, seen, corners, faces = mesh.uv_layers["bake"].data, {}, bytearray(), []
    for p in mesh.polygons:
        for i in p.loop_indices:
            v = mesh.vertices[mesh.loops[i].vertex_index].co
            key = (round(v.x / S * 16), round(v.z / S * 16), round(-v.y / S * 16), round(uv[i].uv.x * 65535), round((1 - uv[i].uv.y) * 65535))
            if key not in seen:
                seen[key] = len(seen)
                corners += struct.pack("<hhhHH", *key[:3], *(max(0, min(65535, k)) for k in key[3:]))
            faces.append(seen[key])
    head = json.dumps({"w": room.w, "d": room.d, "h": room.h, "corners": len(seen), "count": len(faces), "spots": room.spots,
                       "lamps": [[round(q, 1) for q in l] for l in room.lamps if l[3]]}).encode()
    head += b" " * (-len(head) % 4)
    (OUT / f"{name}.bin").write_bytes(struct.pack("<I", len(head)) + head + np.array(faces, "<u4").tobytes() + bytes(corners))
    print(f"ROOM {name}: {len(faces) // 3} triangles, {(OUT / (name + '.bin')).stat().st_size // 1024} KB shape, {(OUT / (name + '.webp')).stat().st_size // 1024} KB picture, {time.time() - began:.0f} s", flush=True)


OUT.mkdir(exist_ok=True)
for room_name in [a for a in args if not a.startswith("--")] or ROOMS:
    bake(room_name)
