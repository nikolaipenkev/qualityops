"""Convert common JUnit XML reports into the normalized QualityOps format."""
import sys,json,xml.etree.ElementTree as ET
try:
    raw=sys.stdin.buffer.read(2_000_001)
    if len(raw)>2_000_000: raise ValueError('Report too large')
    if b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper(): raise ValueError('DTD and entity declarations are not allowed')
    root=ET.fromstring(raw)
    def tag(el): return el.tag.split('}')[-1]
    if tag(root) not in ('testsuite','testsuites'): raise ValueError('Expected JUnit testsuite or testsuites')
    tests=[]
    for t in root.iter():
        if tag(t)!='testcase': continue
        children={tag(x) for x in t}
        status='failed' if children & {'error','failure'} else 'skipped' if 'skipped' in children else 'passed'
        tests.append({'id':t.get('classname','suite')+'::'+t.get('name','unnamed'),'title':t.get('name','unnamed'),'status':status,'durationMs':round(float(t.get('time','0'))*1000),'risk':'unmapped'})
    if not tests: raise ValueError('No test cases found')
    print(json.dumps(tests))
except (ValueError,ET.ParseError,OverflowError) as e:
    print(str(e),file=sys.stderr);sys.exit(1)
