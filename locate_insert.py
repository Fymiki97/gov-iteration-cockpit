import cv2
import numpy as np

# 我们来看看 crop_sidebar.png 的原图里红框覆盖在什么地方
# 我们可以直接将原图的红框标出来，并分析其纵向 y 坐标在侧边栏中的结构
# 在 DashboardPage.tsx 中：
# <div className={`border-b border-[#E4ECFC] ${sidebarCollapsed ? "px-3 py-4" : "px-5 py-5"}`}> ... 标题区 ... </div>
# 然后就是：
# <nav className={`flex-1 py-4 space-y-1 ${sidebarCollapsed ? "px-2" : "px-3"}`}> ... 导航项 ... </div>
# 红框 x=22, y=149, w=465, h=63，正是位于 border-b 标题区下方，nav 导航项上方！
# 也就是在 </div> 和 <nav> 之间插入 Tab 页。
print("位置确定：在侧边栏标题区下方的 border-b 线下侧、菜单 nav 上侧插入年份切换 Tab")
