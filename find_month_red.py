import cv2
import numpy as np

# 我们来看看 image_74bea8da.png 中的红色选区
image_path = "/var/folders/mx/t21r6_hx34q8rgslx033f1fr0000gn/T/comate_app_clipboard/image_74bea8da.png"
img = cv2.imread(image_path)
if img is not None:
    # 转换为 HSV 查找红色区域
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    lower_red1 = np.array([0, 100, 100])
    upper_red1 = np.array([10, 255, 255])
    lower_red2 = np.array([170, 100, 100])
    upper_red2 = np.array([180, 255, 255])
    mask = cv2.inRange(hsv, lower_red1, upper_red1) + cv2.inRange(hsv, lower_red2, upper_red2)
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for i, cnt in enumerate(contours):
        x, y, r_w, r_h = cv2.boundingRect(cnt)
        if r_w > 10 and r_h > 10:
            print(f"Red region {i}: x={x}, y={y}, w={r_w}, h={r_h}")
            crop = img[max(0, y-30):min(img.shape[0], y+r_h+30), max(0, x-30):min(img.shape[1], x+r_w+30)]
            cv2.imwrite(f"crop_month_{i}.png", crop)
            print(f"Saved crop_month_{i}.png")
