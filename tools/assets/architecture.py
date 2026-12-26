"""Local Rosario bay kit. Run with Blender 5.3 from MCP or --background."""
from pathlib import Path
exec(Path(__file__).with_name('street.py').read_text(encoding='utf-8-sig').split('ink,cream,red,skin,hair=')[0])

def slats(count, x, y, z, width, step):
    # Evaluate the node graph once. Export as a single instanced bay, not separate draw calls.
    graph=bpy.data.node_groups.new('LC Louvers','GeometryNodeTree')
    graph.interface.new_socket(name='Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry')
    make=graph.nodes.new
    line=make('GeometryNodeMeshLine')
    line.inputs['Count'].default_value=count
    line.inputs['Offset'].default_value=(0,0,step)
    cube=make('GeometryNodeMeshCube')
    cube.inputs['Size'].default_value=(width,.023,step*.64)
    inst=make('GeometryNodeInstanceOnPoints')
    real=make('GeometryNodeRealizeInstances')
    output=make('NodeGroupOutput')
    for a,b,key in [(line,inst,'Points'),(cube,inst,'Instance'),(inst,real,'Geometry'),(real,output,'Geometry')]:
        graph.links.new(a.outputs[0],b.inputs[key])
    obj=bpy.data.objects.new('Slats',bpy.data.meshes.new('Slats'))
    stage.collection.objects.link(obj)
    obj.modifiers.new('Louvers','NODES').node_group=graph
    geo=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    start=len(verts)
    for v in geo.vertices:
        verts.append(tuple(v.co[i]+d for i,d in enumerate((x,-z,y))))
    for f in geo.polygons:
        faces.append(tuple(start+i for i in f.vertices))
        colors.append((.54,.55,.54,1))
        smooth.append(False)
    mesh=obj.data
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.meshes.remove(mesh)
    bpy.data.node_groups.remove(graph)

stage=bpy.data.scenes.new('LC Architecture')
previous=bpy.context.window.scene
try:
    bpy.context.window.scene=stage
    for side in [-1,1]:
        block('cec5ad',side*.52,.5,.061,.055,1,.12)
    block('eee2cc',0,-.025,.10,1.19,.055,.20)
    block('ebddc7',0,1.02,.09,1.15,.05,.18)
    block('786960',0,.985,.055,1,.027,.11)
    finish('Reveal')
    block('ddd7ca',0,0,.185,.79,.53,.37,.03)
    block('383c40',-.065,0,.373,.58,.42,.02)
    slats(9,-.065,-.176,.392,.58,.044)
    for side in [-1,1]:
        block('635f5a',side*.27,-.29,.2,.05,.06,.4)
    finish('Condenser')
    block('4b5153',0,1.22,.024,.86,2.44,.046)
    slats(16,0,.13,.06,.845,.145)
    for side in [-1,1]:
        block('514944',side*.447,1.23,.09,.045,2.46,.18)
    block('c2ae92',0,2.52,.13,.96,.21,.26)
    finish('Garage')
    loft('3b444a',[(y,r,r,0,0) for y,r in [(0,.57),(.1,.61),(.14,.58),(.5,.58),(.54,.61),(.58,.58),(1,.58),(1.04,.61),(1.1,.58),(1.18,.38),(1.25,.38)]],16)
    block('988f83',0,-.08,0,1.36,.16,1.36)
    finish('Tank')
    path=root/'tools/worldgen/cache/park/architecture.glb'
    path.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(path),use_active_scene=True,export_format='GLB',export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True)
    print([(o.name,len(o.data.polygons)) for o in stage.objects])
finally:
    bpy.context.window.scene=previous
    for obj in list(stage.objects):
        mesh=obj.data
        bpy.data.objects.remove(obj,do_unlink=True)
        bpy.data.meshes.remove(mesh)
    bpy.data.scenes.remove(stage)
