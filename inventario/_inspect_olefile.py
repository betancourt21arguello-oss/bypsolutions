"""Examina el código loadfat de olefile."""
import olefile
f = open(olefile.__file__, 'r')
src = f.read()
f.close()
idx = src.find('def loadfat')
if idx >= 0:
    print(src[idx:idx+2500])
else:
    print('loadfat not found')