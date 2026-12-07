/**
 * Bảng vật phẩm hành trang — 默认表定义
 */
export const inventorySheet = {
  uid: "sheet_in05z9vz",
  name: "Bảng vật phẩm hành trang",
  sourceData: {
    note: "Sổ ghi các đạo cụ quan trọng, vật phẩm tiêu hao, trang bị và vật phẩm nhiệm vụ then chốt mà nhân vật chính đang giữ (đồ lặt vặt mang theo hằng ngày ghi vào “Bảng thông tin nhân vật chính·Tài sản mang theo”, tránh ghi trùng với bảng 1).\n\n【Định nghĩa cột】 (số cột đánh từ 0)\n- Cột 0: Tên vật phẩm item_name (bắt buộc, duy nhất, không được trùng tên)\n- Cột 1: Số lượng quantity (chỉ điền số, không kèm đơn vị)\n- Cột 2: Mô tả/Hiệu quả description (chức năng, trạng thái hoặc nguồn gốc)\n- Cột 3: Loại category (ví dụ “Trang bị”, “Công cụ”, “Tiêu hao”, “Vật phẩm then chốt”)",
    initNode: "Khi khởi tạo câu chuyện, thêm các vật phẩm quan trọng ban đầu của nhân vật chính theo cốt truyện và thiết lập; nếu thế giới quan hoặc phần mở đầu không có thiết lập tương ứng thì để trống, không chèn hàng, tuyệt đối không bịa.",
    deleteNode: "Khi vật phẩm dùng hết, bị vứt bỏ hoặc hư hỏng thì xóa theo item_name hoặc quantity<=0.\nVí dụ SQL: DELETE FROM inventory WHERE item_name = 'Băng gạc cấp cứu';",
    updateNode: "Khi số lượng hoặc trạng thái vật phẩm đã có thay đổi thì cập nhật theo item_name.\nVí dụ SQL: UPDATE inventory SET quantity = quantity + 2 WHERE item_name = 'Băng gạc cấp cứu';",
    insertNode: "Thêm khi nhân vật chính nhận được vật phẩm quan trọng mới chưa có trong hành trang.\nVí dụ SQL: INSERT INTO inventory (item_name, quantity, description, category) VALUES ('Chìa khóa đồng', 1, 'Chìa khóa cửa hông phòng lưu trữ cũ', 'Vật phẩm then chốt');",
    ddl: `CREATE TABLE inventory ( -- Bảng vật phẩm hành trang
  row_id INTEGER PRIMARY KEY, -- Số hàng
  item_name TEXT NOT NULL UNIQUE, -- Tên vật phẩm
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity > 0), -- Số lượng
  description TEXT, -- Mô tả/Hiệu quả
  category TEXT -- Loại
);`
  },
  content: [
    [
      "row_id",
      "Tên vật phẩm",
      "Số lượng",
      "Mô tả/Hiệu quả",
      "Loại"
    ]
  ],
  updateConfig: {
    uiSentinel: -1,
    contextDepth: -1,
    updateFrequency: -1,
    batchSize: -1,
    skipFloors: -1
  },
  exportConfig: {
    enabled: false,
    splitByRow: false,
    entryName: "Bảng vật phẩm hành trang",
    entryType: "constant",
    keywords: "",
    preventRecursion: true,
    injectionTemplate: "",
    extraIndexEnabled: false,
    extraIndexEntryName: "Bảng vật phẩm hành trang-Chỉ mục",
    extraIndexColumns: [],
    extraIndexColumnModes: {},
    extraIndexInjectionTemplate: "",
    entryPlacement: {
      position: "at_depth_as_system",
      depth: 2,
      order: 10000
    },
    extraIndexPlacement: {
      position: "at_depth_as_system",
      depth: 2,
      order: 10010
    },
    fixedEntryPlacement: {
      position: "at_depth_as_system",
      depth: 2,
      order: 99990
    },
    fixedIndexPlacement: {
      position: "at_depth_as_system",
      depth: 2,
      order: 99991
    }
  },
  orderNo: 4
};
