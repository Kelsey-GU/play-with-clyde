import os
from PIL import Image, ImageFilter

def smart_crop_1_1(image_path):
    img = Image.open(image_path)
    w, h = img.size
    
    if w == h:
        print(f"{image_path} is already 1:1 ({w}x{h}). Skipping crop.")
        return img
        
    min_dim = min(w, h)
    
    if w > h:
        # Horizontal image: find best horizontal offset
        gray = img.convert('L')
        edges = gray.filter(ImageFilter.FIND_EDGES)
        
        target_sh = 100
        target_sw = int((w / h) * target_sh)
        small_edges = edges.resize((target_sw, target_sh))
        sw, sh = small_edges.size
        s_min_dim = sh
        
        scol_energy = [sum(small_edges.getpixel((x, y)) for y in range(sh)) for x in range(sw)]
        
        s_win = s_min_dim
        current_sum = sum(scol_energy[:s_win])
        max_energy = current_sum
        best_s_left = 0
        
        for x in range(1, sw - s_win + 1):
            current_sum = current_sum - scol_energy[x - 1] + scol_energy[x + s_win - 1]
            if current_sum > max_energy:
                max_energy = current_sum
                best_s_left = x
                
        left = int(best_s_left * (w / sw))
        left = max(0, min(left, w - min_dim))
        crop_box = (left, 0, left + min_dim, min_dim)
    else:
        # Vertical image: find best vertical offset
        gray = img.convert('L')
        edges = gray.filter(ImageFilter.FIND_EDGES)
        
        target_sw = 100
        target_sh = int((h / w) * target_sw)
        small_edges = edges.resize((target_sw, target_sh))
        sw, sh = small_edges.size
        s_min_dim = sw
        
        srow_energy = [sum(small_edges.getpixel((x, y)) for x in range(sw)) for y in range(sh)]
        
        s_win = s_min_dim
        current_sum = sum(srow_energy[:s_win])
        max_energy = current_sum
        best_s_top = 0
        
        for y in range(1, sh - s_win + 1):
            current_sum = current_sum - srow_energy[y - 1] + srow_energy[y + s_win - 1]
            if current_sum > max_energy:
                max_energy = current_sum
                best_s_top = y
                
        top = int(best_s_top * (h / sh))
        top = max(0, min(top, h - min_dim))
        crop_box = (0, top, min_dim, top + min_dim)
        
    print(f"Smart cropped {os.path.basename(image_path)} from {img.size} to {min_dim}x{min_dim} using crop box {crop_box}.")
    return img.crop(crop_box)

def main():
    dir_path = 'clyde-puzzle/assets/images'
    supported_extensions = ('.jpg', '.jpeg', '.png')
    
    for filename in os.listdir(dir_path):
        if filename.lower().endswith(supported_extensions):
            # Skip backups and already processed files if we only want to process original ones
            if 'backup' in filename.lower():
                continue
            
            filepath = os.path.join(dir_path, filename)
            # Create a backup of the original image first
            backup_filepath = os.path.join(dir_path, f"{os.path.splitext(filename)[0]}_original{os.path.splitext(filename)[1]}")
            if not os.path.exists(backup_filepath):
                img_orig = Image.open(filepath)
                img_orig.save(backup_filepath)
                print(f"Created backup of original image to {os.path.basename(backup_filepath)}.")
            
            # Crop
            cropped_img = smart_crop_1_1(filepath)
            cropped_img.save(filepath, quality=95)

if __name__ == '__main__':
    main()
