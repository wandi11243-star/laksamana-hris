# Reproduce model-liveness/*.onnx from the official weights of
# minivision-ai/Silent-Face-Anti-Spoofing (Apache-2.0), commit
# b6d5f04ad78778917853b25c778acef6d5626d15. Run from that repo's root with
# torch + onnx installed: python ekspor-liveness.py <folder-keluar>
# A softmax head is added so the ONNX output is [fake, real, fake].
import sys, torch, torch.nn.functional as F
sys.path.insert(0, '.')
from src.model_lib.MiniFASNet import MiniFASNetV2, MiniFASNetV1SE
from collections import OrderedDict
class Soft(torch.nn.Module):
    def __init__(s, m): super().__init__(); s.m = m
    def forward(s, x): return F.softmax(s.m(x), dim=1)
for nama, kls, keluar in [('2.7_80x80_MiniFASNetV2.pth', MiniFASNetV2, 'minifasnet_v2_2.7_80x80.onnx'), ('4_0_0_80x80_MiniFASNetV1SE.pth', MiniFASNetV1SE, 'minifasnet_v1se_4.0_80x80.onnx')]:
    m = kls(conv6_kernel=(5, 5))
    sd = torch.load('resources/anti_spoof_models/' + nama, map_location='cpu')
    sd = OrderedDict((k[7:] if k.startswith('module.') else k, v) for k, v in sd.items())
    m.load_state_dict(sd); m.eval()
    torch.onnx.export(Soft(m), torch.zeros(1, 3, 80, 80), sys.argv[1] + '/' + keluar, input_names=['input'], output_names=['prob'], opset_version=13, dynamo=False)
    print('ok', keluar)
