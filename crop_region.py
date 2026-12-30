import cv2
import numpy as np

image_path = "/var/folders/mx/t21r6_hx34q8rgslx033f1fr0000gn/T/comate_app_clipboard/image_3e4a5fc6.png"
img = cv2.imread(image_path)
if img is not None:
    # 裁剪 Region 12 (x=22, y=149, w=465, h=63)，向上和向下扩展一点以便看清上下文
    # 它的真实范围大约是 x 处于 0 到 500, y 处于 50 到 300
    crop = img[50:350, 0:500]
    cv2.imwrite("crop_sidebar.png", crop)
    print("Crop saved to crop_sidebar.png")
