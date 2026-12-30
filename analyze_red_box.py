import cv2
import numpy as np

# 加载图片
image_path = "/var/folders/mx/t21r6_hx34q8rgslx033f1fr0000gn/T/comate_app_clipboard/image_3e4a5fc6.png"
img = cv2.imread(image_path)
if img is None:
    print("Cannot read image")
else:
    h, w, c = img.shape
    print(f"Image resolution: {w}x{h}")
    
    # 转换为 HSV 查找红色区域
    hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)
    
    # 红色范围可能有两个区间
    lower_red1 = np.array([0, 100, 100])
    upper_red1 = np.array([10, 255, 255])
    lower_red2 = np.array([170, 100, 100])
    upper_red2 = np.array([180, 255, 255])
    
    mask1 = cv2.inRange(hsv, lower_red1, upper_red1)
    mask2 = cv2.inRange(hsv, lower_red2, upper_red2)
    mask = mask1 + mask2
    
    # 查找轮廓
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    print(f"Found {len(contours)} red regions")
    for i, cnt in enumerate(contours):
        x, y, r_w, r_h = cv2.boundingRect(cnt)
        if r_w > 10 and r_h > 10:  # 排除小噪点
            print(f"Region {i}: x={x}, y={y}, w={r_w}, h={r_h}")
            # 裁剪并保存，或打印周围像素代表的含义
            # 我们可以在图片上标记并输出
