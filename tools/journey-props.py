"""Models the plants and the traveller of the learning game in Blender.

blender --background --factory-startup --python tools/journey-props.py

Writes reading-room/journey-props.bin, which journey-models.js reads. One unit is one unit of the map,
x runs east, y up and z south. Colours are vertex colours, and the shade in the folds is measured with rays.
"""
import json, math, random, struct, sys
from pathlib import Path
import bmesh, bpy
from mathutils import Matrix, Vector, noise
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parent.parent / "reading-room" / "journey-props.bin"
TAU = math.tau
# The numbers of the surfaces in journey-models.js.
PLAIN, METAL, TIMBER, LEAVES, FABRIC, BRIGHT, ROCK = 0, 5, 6, 7, 8, 10, 13


def rgb(text):
    return tuple(int(text[i:i + 2], 16) / 255 for i in (1, 3, 5))


class Model:
    """Collects parts, each with one colour and one surface, in map units with y up."""

    def __init__(self):
        self.verts, self.faces, self.looks = [], [], []

    def add(self, bm, color, mat, shade=None):
        """shade(co) gives a factor for the colour of a corner."""
        bm.verts.ensure_lookup_table()
        base = len(self.verts)
        self.verts += [v.co.copy() for v in bm.verts]
        for f in bm.faces:
            ids = [v.index for v in f.verts]
            for k in range(2, len(ids)):
                tri = (ids[0], ids[k - 1], ids[k])
                self.faces.append(tuple(base + i for i in tri))
                look = []
                for i in tri:
                    k2 = shade(bm.verts[i].co) if shade else 1
                    look.append(tuple(min(1, max(0, c * k2)) for c in color))
                self.looks.append((look, mat))
        bm.free()


def lathe(profile, n=24, wave=None, center=(0, 0, 0), flat=1, top=True):
    """Turns [radius, height] pairs about the upright axis. wave(angle, t) adds folds to the radius."""
    bm, rings, count = bmesh.new(), [], len(profile) - 1
    for j, (r, h) in enumerate(profile):
        ring = []
        for i in range(n):
            a = i / n * TAU
            q = r * (1 + (wave(a, j / count) if wave else 0))
            ring.append(bm.verts.new((center[0] + math.cos(a) * q, center[1] + h, center[2] + math.sin(a) * q * flat)))
        rings.append(ring)
    for j in range(count):
        for i in range(n):
            k = (i + 1) % n
            bm.faces.new((rings[j][k], rings[j][i], rings[j + 1][i], rings[j + 1][k]))
    if top:
        bm.faces.new(list(reversed(rings[-1])))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.01)
    bm.verts.index_update()
    return bm


def tube(points, radii, n=8, wave=None):
    """A bent pipe through some points."""
    bm, rings = bmesh.new(), []
    for i, p in enumerate(points):
        p = Vector(p)
        way = (Vector(points[min(i + 1, len(points) - 1)]) - Vector(points[max(i - 1, 0)])).normalized()
        side = way.cross(Vector((0, 0, 1)) if abs(way.z) < .9 else Vector((1, 0, 0))).normalized()
        up = side.cross(way)
        rings.append([bm.verts.new(p + (side * math.cos(k / n * TAU) + up * math.sin(k / n * TAU)) * radii[i] * (1 + (wave(k / n * TAU, i) if wave else 0))) for k in range(n)])
    for a, b in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    bm.faces.new(rings[-1])
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.verts.index_update()
    return bm


def soft(size, bevel, at=(0, 0, 0), turn=0, segments=2):
    """A box with rounded edges, standing on its foot."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    bmesh.ops.bevel(bm, geom=bm.edges, offset=bevel, segments=segments, affect="EDGES", profile=.6)
    bmesh.ops.rotate(bm, matrix=Matrix.Rotation(turn, 3, "Y"), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(at[0], at[1] + size[1] / 2, at[2]), verts=bm.verts)
    bm.verts.index_update()
    return bm


def crown(lumps, faces, seed, rough=.16, voxel=2.4, grain=.055):
    """Round clumps grown into one leafy body, roughened, and thinned to a number of triangles."""
    bm = bmesh.new()
    for x, y, z, r, flat in lumps:
        m = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((r, r * flat, r, 1))
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1, matrix=m)
    mesh = bpy.data.meshes.new("crown")
    bm.to_mesh(mesh)
    bm.free()
    ob = bpy.data.objects.new("crown", mesh)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    m = ob.modifiers.new("one", "REMESH")
    m.mode, m.voxel_size = "VOXEL", voxel
    bpy.ops.object.modifier_apply(modifier="one")
    off = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
    # Leaves gather in tufts: a coarse swell, then smaller ones.
    for v, n in [(v, v.normal.copy()) for v in ob.data.vertices]:
        p = v.co
        v.co = p + n * (noise.noise(p * grain + off) * rough * 26 + max(0, noise.noise(p * grain * 2.7 + off)) * rough * 20)
    m = ob.modifiers.new("less", "DECIMATE")
    m.ratio = min(1, faces / len(ob.data.polygons) / 2)
    bpy.ops.object.modifier_apply(modifier="less")
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bpy.data.objects.remove(ob)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    return bm


def lit(low, high, depth=.3, seed=0):
    """Sunlit on top and deeper green below, with a little change from tuft to tuft."""
    return lambda co: 1 - depth + depth * 1.35 * max(0, min(1, (co.y - low) / (high - low))) + .10 * noise.noise(co * .11 + Vector((seed, 0, 0)))


BARK = rgb("#a27a58")


def trunk(points, radii, n=9, seed=0):
    return tube(points, radii, n, lambda a, i: .09 * math.sin(a * 3 + i * .8 + seed))


# A walking traveller is fifty units high, so every crown begins above sixty.
def round_tree(m, color, seed, faces=520):
    r = random.Random(seed)
    m.add(trunk([(0, -6, 0), (1, 14, 0), (-1, 34, 1), (0, 56, 0), (1, 74, 0)], [7.5, 5, 4.2, 4, 3]), BARK, TIMBER)
    for a, x, z in ((.2, 17, 7), (2.4, -15, 10), (4.3, -3, -17)):
        m.add(trunk([(0, 46, 0), (x * .5, 58, z * .5), (x, 72, z)], [3, 2.4, 1.6], 6, a), BARK, TIMBER)
    lumps = [(0, 100, 0, 27, .86), (22, 86, 8, 21, .8), (-20, 88, 12, 21, .8), (-4, 84, -22, 21, .8), (12, 104, -10, 18, .85), (-13, 107, -2, 16, .9)]
    m.add(crown([(x + r.uniform(-3, 3), y + r.uniform(-2, 2), z + r.uniform(-3, 3), q, f) for x, y, z, q, f in lumps], faces, seed), rgb(color), LEAVES, lit(66, 122, .32, seed))


def cypress(m):
    m.add(trunk([(0, -6, 0), (0, 12, 0), (0, 30, 0)], [5, 4, 3]), BARK, TIMBER)
    bm = lathe([(0, 7), (7, 10), (11.5, 20), (13.2, 36), (12.6, 58), (10.6, 84), (7.6, 110), (4.2, 132), (0, 146)], 22,
               lambda a, t: .10 * math.sin(a * 5 + t * 9) + .07 * math.sin(a * 9 - t * 14), top=False)
    m.add(bm, rgb("#6b9a78"), LEAVES, lit(8, 140, .3, 3))


def palm(m):
    pts = [(math.sin(i / 9 * 1.2) * 9 - 2, i * 11.4 - 5, 0) for i in range(10)]
    m.add(tube(pts, [7, 5.4, 4.9, 4.6, 4.4, 4.2, 4.1, 4, 4.2, 5.4], 9, lambda a, i: .10 if i % 2 else -.04), rgb("#b08a63"), TIMBER, lambda co: .82 + .2 * (int(co.y / 11.4) % 2))
    x, y = pts[-1][0], pts[-1][1]
    for i in range(15):
        a, lift, long = i / 15 * TAU + (i % 3) * .12, (.95, .55, .15)[i % 3], (50, 57, 52)[i % 3]
        bm, rows, n = bmesh.new(), [], 9
        for j in range(n + 1):
            t = j / n
            out = long * (t - .16 * t * t)
            up = y + 3 + long * (lift * math.sin(t * 1.9) - (.62 - lift * .1) * t * t)
            wide = 9.5 * math.sin(math.pi * min(1, .12 + t * .9)) * (1.12 if j % 2 else .72)
            c, s = math.cos(a), math.sin(a)
            rows.append([bm.verts.new((x + c * out - s * w, max(63, up - abs(w) * .55), s * out + c * w)) for w in (-wide, 0, wide)])
        for p, q in zip(rows, rows[1:]):
            for k in (0, 1):
                bm.faces.new((p[k], p[k + 1], q[k + 1], q[k]))
        back = bmesh.ops.duplicate(bm, geom=list(bm.faces) + list(bm.edges) + list(bm.verts))
        bmesh.ops.reverse_faces(bm, faces=[g for g in back["geom"] if isinstance(g, bmesh.types.BMFace)])
        bm.verts.index_update()
        m.add(bm, rgb("#86ad6c"), LEAVES, lambda co: .74 + .4 * min(1, Vector((co.x - x, 0, co.z)).length / 50))
    for k in range(5):
        ball = crown([(x + math.cos(k * 1.26) * 7, y - 5, math.sin(k * 1.26) * 7, 5, 1.3)], 40, k, 0, 1.4)
        m.add(ball, rgb("#c98452" if k % 2 else "#b56f49"), FABRIC)


def olive(m):
    for a in (0, 2.2, 4.2):
        c, s = math.cos(a), math.sin(a)
        m.add(trunk([(c * 5, -6, s * 5), (c * 2, 14, s * 2), (c * 5, 32, s * 4), (c * 13, 54, s * 12), (c * 17, 68, s * 16)], [5.5, 4.4, 3.8, 2.8, 1.8], 7, a), rgb("#94806c"), TIMBER)
    m.add(crown([(16, 78, 5, 17, .8), (-13, 80, 14, 16, .8), (-8, 79, -16, 16, .8), (2, 90, 0, 18, .75), (13, 86, -11, 12, .85)], 460, 11, .22, 2.2, .075), rgb("#b4c19b"), LEAVES, lit(62, 104, .3, 5))


def shrub(m):
    m.add(crown([(0, 5, 0, 11, .85), (9, 4, 5, 8, .8), (-8, 4, 5, 8, .8), (1, 4, -8, 7.5, .8)], 130, 4, .13, 1.8, .13), rgb("#8db274"), LEAVES, lit(0, 15, .36, 7))


def stone(m):
    for i, (x, z, r, f) in enumerate(((0, 0, 10, .75), (10, 4, 6, .7), (-6, 8, 4, .7))):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
        for v in bm.verts:
            k = 1 + .3 * noise.noise(v.co * 1.3 + Vector((i * 9.1, 2, 5)))
            # Cut flat here and there, as split rock is.
            v.co = Vector((min(.82, v.co.x * k), min(.8, v.co.y * k), max(-.85, v.co.z * k)))
            v.co = Vector((x + v.co.x * r, 1.5 + v.co.y * r * f, z + v.co.z * r))
        bm.verts.index_update()
        m.add(bm, rgb("#dccbb0"), ROCK, lambda co: .82 + .22 * co.y / 9)


CREAM, GOLD, WOOD, DARK = rgb("#fcf4e4"), rgb("#dfae5c"), rgb("#a87a55"), rgb("#6f5140")
WHITE = (.93, .93, .93)


# The traveller, sixty units high before scaling, in pieces that the player chooses and colours. White parts take the
# chosen colour. There is no face: the head is plain, in the shade of its own cloth.
def robe(m):
    m.add(lathe([(0, 1.6), (13.4, 1.4), (14.0, 2.2), (13.2, 7), (11.9, 13), (10.6, 19), (9.5, 24), (9.0, 27), (9.2, 30), (9.7, 34), (9.0, 38), (6.2, 40.6), (3.6, 41.6)], 44, folds, flat=.84), WHITE, FABRIC, lambda co: .84 + .16 * min(1, co.y / 30))


def folds(a, t):
    return (1 - t) ** 1.4 * (.075 * math.sin(a * 9 + .6 * math.sin(a * 2)) + .045 * math.sin(a * 5 + 1.3))


def trim(m):
    m.add(lathe([(13.0, 1.2), (14.5, 1.0), (14.7, 3.0), (13.9, 3.6)], 44, lambda a, t: folds(a, .02), flat=.84, top=False), WHITE, FABRIC)
    m.add(tube([(math.cos(a) * 6.2, 40.2, math.sin(a) * 5.4) for a in (i / 24 * TAU for i in range(25))], [1.0] * 25, 6), WHITE, FABRIC)


def belt(m):
    m.add(lathe([(9.2, 23.6), (10.1, 24), (10.2, 27.6), (9.3, 28)], 30, lambda a, t: .02 * math.sin(a * 7), flat=.86, top=False), WHITE, FABRIC)
    m.add(tube([(6.4, 26, 7.0), (7.0, 21, 8.4), (7.4, 14.5, 9.6)], [1.6, 1.8, 2.4], 7), WHITE, FABRIC)


def cloak(m):
    # Open in front.
    bm, rows = bmesh.new(), []
    for h, r in ((5, 15.2), (12, 13.9), (20, 12.4), (28, 11.4), (34, 11.0), (38.6, 9.4), (41.0, 6)):
        ring = []
        for k in range(31):
            a = math.pi / 2 + .62 + (TAU - 1.24) * k / 30
            q = r * (1 + .05 * math.sin(a * 8) * (1 - h / 44))
            ring.append((math.cos(a) * q, h, math.sin(a) * q * .87))
        rows.append(ring)
    out = [[bm.verts.new(p) for p in ring] for ring in rows]
    inn = [[bm.verts.new((p[0] * .93, p[1], p[2] * .93)) for p in ring] for ring in rows]
    for j in range(len(rows) - 1):
        for k in range(30):
            bm.faces.new((out[j][k], out[j + 1][k], out[j + 1][k + 1], out[j][k + 1]))
            bm.faces.new((inn[j][k + 1], inn[j + 1][k + 1], inn[j + 1][k], inn[j][k]))
        for k in (0, 30):
            f = (out[j][k], inn[j][k], inn[j + 1][k], out[j + 1][k])
            bm.faces.new(f if k == 0 else tuple(reversed(f)))
    for k in range(30):
        bm.faces.new((out[0][k], out[0][k + 1], inn[0][k + 1], inn[0][k]))
    bm.verts.index_update()
    m.add(bm, WHITE, FABRIC, lambda co: .86 + .14 * co.y / 40)


def bag(m):
    m.add(soft((4.6, 9.6, 10.4), 1.1, (-12.6, 14, 1.5), .12), WOOD, TIMBER)
    m.add(soft((3.0, 4.6, 7.6), .5, (-12.4, 22, 1.5), .12), CREAM, FABRIC)
    m.add(soft((5.0, 5.4, 10.8), 1.0, (-12.9, 19.4, 1.5), .12), DARK, TIMBER)
    m.add(tube([(-12, 24, 4), (-8, 33, 8.6), (0, 38.4, 8), (6.4, 41, 2)], [.9, .9, .9, .9], 6), DARK, TIMBER)


def arm(m):
    m.add(lathe([(0, -17.6), (4.1, -17.2), (4.6, -15), (4.2, -11), (3.7, -5), (3.4, -1), (1.8, 1.4), (0, 1.8)], 16, lambda a, t: .06 * math.sin(a * 5) * (1 - t), top=False), WHITE, FABRIC)
    m.add(crown([(0, -19.0, 0, 2.6, 1.15)], 60, 2, 0, .8), SKIN, FABRIC)


SKIN = rgb("#ead6bd")


def head(m):
    m.add(crown([(0, 46.4, .6, 6.7, 1.12)], 240, 1, 0, .9), SKIN, FABRIC, lambda co: .86 + .14 * min(1, max(0, (co.y - 40) / 12)))


def ring(r, y, flat=1.0, n=26, tilt=0.0, turn=0.0):
    return [(math.cos(a) * r, y + math.sin(a + turn) * r * tilt, math.sin(a) * r * flat) for a in (i / n * TAU for i in range(n + 1))]


def turban(m):
    # Three turns of cloth laid slantwise, and a tail down the back.
    for j, (y, r, q, tilt) in enumerate(((49.4, 6.7, 2.7, .20), (52.6, 6.3, 2.9, -.24), (55.4, 4.9, 2.7, .16))):
        m.add(tube(ring(r, y, 1.04, 26, tilt, j * 1.7), [q * (1 + .06 * math.sin(i * 2.1 + j)) for i in range(27)], 9), WHITE, FABRIC, lambda co: .9 + .12 * (co.y - 46) / 14)
    m.add(crown([(0, 56.2, 0, 4.8, .8)], 90, 6, 0, .9), WHITE, FABRIC, lambda co: .82)
    m.add(tube([(-1.5, 50, -7.4), (-2, 43, -9.8), (-1.4, 35, -12.4), (-2.4, 28, -13.6)], [2.6, 3.0, 2.8, 2.2], 8), WHITE, FABRIC, lambda co: .86 + .14 * (co.y - 28) / 22)


def cap(m):
    m.add(lathe([(7.0, 48.6), (7.5, 49), (7.4, 53), (6.6, 55.8), (4, 57.4), (0, 57.9)], 26, top=False), WHITE, FABRIC, lambda co: .9 + .1 * (co.y - 48) / 9)
    m.add(tube(ring(7.5, 49.8), [.75] * 27, 6), WHITE, FABRIC, lambda co: .78)


def drape(m, rows, n=34):
    """A cloth that hangs round the head. Each row is a height, a radius, half the opening in front, a shift and its folds."""
    bm = bmesh.new()
    make = lambda k: [[bm.verts.new((math.cos(a) * r * k * (1 + w * math.sin(a * 7)), y, .5 + d + math.sin(a) * r * k)) for a in (math.pi / 2 + g + (TAU - 2 * g) * i / n for i in range(n + 1))] for y, r, g, d, w in rows]
    out, inn = make(1), make(.92)
    for j in range(len(rows) - 1):
        for i in range(n):
            bm.faces.new((out[j][i], out[j + 1][i], out[j + 1][i + 1], out[j][i + 1]))
            bm.faces.new((inn[j][i + 1], inn[j + 1][i + 1], inn[j + 1][i], inn[j][i]))
        for i in (0, n):
            f = (out[j][i], inn[j][i], inn[j + 1][i], out[j + 1][i])
            bm.faces.new(f if i == 0 else tuple(reversed(f)))
    for i in range(n):
        bm.faces.new((out[0][i], out[0][i + 1], inn[0][i + 1], inn[0][i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.02)
    bm.verts.index_update()
    m.add(bm, WHITE, FABRIC, lambda co: .84 + .16 * (co.y - 26) / 30)


def shawl(m):
    # A head cloth held by a cord.
    drape(m, [(29, 12.6, .9, -1.2, .05), (35, 11.4, .85, -1, .05), (40, 9.8, .75, -.6, .04), (45, 8.6, .72, 0, .02), (50, 8.0, .60, 0, 0), (54, 6.6, .3, 0, 0), (57, 3.6, .02, 0, 0), (57.8, .1, .02, 0, 0)])
    for y in (51.6, 53.2):
        m.add(tube(ring(7.7 if y < 52 else 7.3, y), [.85] * 27, 7), rgb("#3c332d"), FABRIC)


def veil(m):
    # Drawn close about the face, and falling over the shoulders.
    drape(m, [(24, 13.4, .02, -.6, .06), (30, 13.0, .02, -.6, .05), (35, 11.6, .02, -.4, .04), (39, 9.2, .05, 0, .02), (42, 8.0, .42, 0, 0), (46, 8.0, .62, 0, 0), (50, 7.8, .56, 0, 0), (54, 6.2, .25, 0, 0), (56.8, 3.2, .02, 0, 0), (57.4, .1, .02, 0, 0)])


def foot(m):
    m.add(soft((5, 3.6, 10), 1.4, (0, -.6, 2), 0, 3), rgb("#7a5a44"), TIMBER)


def staff(m):
    m.add(tube([(0, 0, 0), (.3, 20, .2), (-.2, 42, -.2), (0, 60, 0), (0, 64, 1.6), (0, 65.6, 4.6), (0, 64, 7)], [1.3, 1.2, 1.15, 1.15, 1.1, 1, .8], 8), rgb("#96694a"), TIMBER)


def lantern(m):
    m.add(tube([(0, 0, 0), (0, -3.4, 0)], [.35, .35], 5), DARK, METAL)
    m.add(lathe([(0, -3), (1.1, -3.4), (2.2, -4.6), (4.4, -6), (4.8, -7), (4.2, -7.4)], 12, top=False), GOLD, METAL)
    m.add(crown([(0, -11.4, 0, 3.3, 1.2)], 60, 3, 0, .9), rgb("#ffd27a"), BRIGHT)
    for k in range(6):
        c, s = math.cos(k / 6 * TAU) * 4, math.sin(k / 6 * TAU) * 4
        m.add(tube([(c, -16, s), (c * 1.06, -11.5, s * 1.06), (c, -7, s)], [.42] * 3, 5), GOLD, METAL)
    m.add(lathe([(0, -17.8), (3.2, -17.6), (4.6, -16.6), (4.4, -15.6), (3.6, -15.4), (0, -15.4)], 12, top=False), GOLD, METAL)


MODELS = {
    "round": lambda m: round_tree(m, "#93b873", 1), "blossom": lambda m: round_tree(m, "#f2c9c6", 5),
    "cypress": cypress, "palm": palm, "olive": olive, "shrub": shrub, "stone": stone,
    "robe": robe, "trim": trim, "belt": belt, "cloak": cloak, "bag": bag, "arm": arm, "head": head,
    "turban": turban, "cap": cap, "shawl": shawl, "veil": veil, "foot": foot, "staff": staff, "lantern": lantern,
}


def shade(m, ground):
    """How open each corner lies to the sky and its surroundings, from nought to one."""
    normals = [Vector() for _ in m.verts]
    for a, b, c in m.faces:
        n = (m.verts[b] - m.verts[a]).cross(m.verts[c] - m.verts[a])
        for i in (a, b, c):
            normals[i] += n
    verts, faces = list(m.verts), list(m.faces)
    if ground:
        k = len(verts)
        verts += [Vector((x, 0, z)) for x, z in ((-300, -300), (-300, 300), (300, 300), (300, -300))]
        faces += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    tree, far = BVHTree.FromPolygons(verts, faces), 46
    rays = []
    for i in range(56):  # an even spread over the half sphere, thicker toward the normal
        r, a = math.sqrt((i + .5) / 56), i * 2.399963
        rays.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(1 - r * r))))
    out = []
    for v, n in zip(m.verts, normals):
        if n.length < 1e-9:
            out.append(1.0)
            continue
        n = n.normalized()
        turn, dark = n.to_track_quat("Z", "Y").to_matrix(), 0
        for ray in rays:
            hit = tree.ray_cast(v + n * .35, turn @ ray, far)
            if hit[0] is not None:
                dark += 1 - (hit[3] / far) ** .7
        out.append(1 - dark / len(rays))
    return out


def write():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    index, blob = {}, bytearray()
    for name, build in MODELS.items():
        m = Model()
        build(m)
        ao = shade(m, name in ("round", "blossom", "cypress", "palm", "olive", "shrub", "stone"))
        index[name] = {"at": len(blob), "faces": len(m.faces)}
        # Each corner of a triangle: position in sixteenths of a unit, colour with the shade as the fourth part, surface.
        for f, (look, mat) in zip(m.faces, m.looks):
            for i, c in zip(f, look):
                v = m.verts[i]
                blob += struct.pack("<hhh5B", *(round(q * 16) for q in v), *(round(q * 255) for q in c), round(ao[i] * 255), mat)
                blob += b"\0"
        print(name, len(m.faces), "triangles, height", round(max(v.y for v in m.verts)), "lowest", round(min(v.y for v in m.verts)), "wide", round(max(math.hypot(v.x, v.z) for v in m.verts)))
    head_ = json.dumps(index).encode()
    head_ += b" " * (-len(head_) % 4)
    OUT.write_bytes(struct.pack("<I", len(head_)) + head_ + blob)
    print("wrote", OUT, OUT.stat().st_size)


write()
