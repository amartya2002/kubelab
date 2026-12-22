import sys, importlib, glob, os
sys.path.insert(0, os.path.dirname(__file__))
import core
for f in sorted(glob.glob(os.path.join(os.path.dirname(__file__), "part*.py"))):
    importlib.import_module(os.path.basename(f)[:-3])
print(core.write_all(sys.argv[1]), "labs written")
print(core.write_qa(sys.argv[1]), "Q&A written")
